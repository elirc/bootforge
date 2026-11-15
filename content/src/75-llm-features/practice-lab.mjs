import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { spotFix } from '../_reading.mjs';

const recall = lesson('recall-deck', 'Recall Deck', `
## Studying with flashcards

Flashcards practise **retrieval**: producing an idea from memory, which strengthens it far more than re-reading. Answer before you flip. The typed cards in this deck check your answer exactly (a status code, a header, a module name); the others are self-rated, so rate them honestly: "I roughly knew" is a miss.

This course rests on a small set of rules you should be able to produce without looking: which failures are retried, what the stop reason tells you, where untrusted text goes in a request, what a cache key must contain, where the tenant filter sits, and how a judge is calibrated.

### Worked example

Front: *"Your retry wrapper sees an error with no status at all. Retry or not?"* Say the answer out loud first: "No. An error without a status is usually a bug in my own code, such as a TypeError, and retrying it three times only delays the stack trace. I retry 408, 429, 5xx and my own timeouts." Then flip. If you said "no" but could not say *why*, rate it lower: the reason is what you need when the next unfamiliar error shows up.

    retryable = err.code === 'TIMEOUT' || isRetryable(err.status)   // undefined status -> false

### Common mistakes

- Flipping first and deciding afterwards that you knew it.
- Memorising a provider's field names instead of the idea (a stop reason by any name).
- Skipping the cards that feel obvious; the obvious rules are the ones broken under deadline.
- Typing near-misses on typed cards and then marking them "meant the same" too generously.
`, [
  typedFlashcard({
    slug: 'card-lab-sse-type',
    front: 'Which `Content-Type` does a Server-Sent Events response use?',
    back: '`text/event-stream`, usually with `Cache-Control: no-cache`.',
    accept: ['text/event-stream'],
    explanation: 'The browser\'s `EventSource` and most proxies recognise the stream by this type.',
  }),
  typedFlashcard({
    slug: 'card-lab-stop-length',
    front: 'In this course\'s client shape, which `stopReason` value means the reply was cut off at the token cap?',
    back: '`length`. Providers name it differently (for example `length` or `max_tokens`), but every API reports it, and a truncated reply must not be stored as complete.',
    accept: ['length', '"length"', 'max_tokens'],
    explanation: 'Check the stop reason before saving or showing generated text as finished.',
  }),
  typedFlashcard({
    slug: 'card-lab-crypto',
    front: 'Which built-in Node module provides `createHash` for building cache keys?',
    back: '`node:crypto` (also importable as `crypto`).',
    accept: ['node:crypto', 'crypto'],
    explanation: '`createHash("sha256").update(text).digest("hex")` gives a 64-character key.',
  }),
  flashcard({
    slug: 'card-lab-untrusted-roles',
    front: 'A ticket body, a retrieved article and the user\'s question: which role does each go in, and why?',
    back: 'All three go in **user** messages. They are untrusted text to work on; only your own fixed instructions go in the system instructions.',
    explanation: 'Putting retrieved text in the system role gives its author the authority of your rules.',
  }),
  flashcard({
    slug: 'card-lab-tenant-filter',
    front: 'Why must the tenant filter run inside the search rather than after a global top-k?',
    back: 'After a global top-k, a large tenant\'s chunks fill every slot and a small tenant gets nothing; and the tempting fix of dropping the filter leaks other tenants\' text into the prompt. Filtering first avoids both.',
    explanation: 'Retrieval is an authorization step as well as a ranking step.',
  }),
  flashcard({
    slug: 'card-lab-cache-key',
    front: 'What makes a response cache key complete, and what makes it stable?',
    back: 'Complete: it includes everything that changes the output (tenant, model, instructions, messages, temperature, max tokens). Stable: it leaves out per-request noise (trace ids, signals) and does not depend on property order.',
    explanation: 'Missing the tenant leaks answers; including noise makes the hit rate zero.',
  }),
  flashcard({
    slug: 'card-lab-repaired',
    front: 'A repair call returns a corrected reply. What does your code do with it before using it?',
    back: 'Runs it through the **same validator** again, from scratch. Repair changes what the model is told, never what your code trusts; after the attempt cap, take the fallback path.',
    explanation: 'A repaired reply can fix one field and break another.',
  }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Studying with Parsons problems

A Parsons problem gives you the right lines in the wrong order. In LLM feature code the order of the lines **is** the safety: the allowlist check comes before the tool call, the tenant filter comes before ranking, the budget is reserved before the model is called and cancelled when it fails.

Before dragging anything, find the line that depends on nothing (usually a guard), then build forward by asking "what does this line need to exist already?". A distractor is usually the unsafe twin of a real line: it passes the model's arguments straight through, mutates a shared array, or skips a check.

### Worked example

Arranging a tool dispatcher: the allowlist guard comes first because nothing else may run for a forbidden tool. The line that strips identity fields must come before the call that uses the cleaned arguments:

    if (!FEATURE_TOOLS.includes(call.name)) return { ok: false, error: 'tool not allowed' };
    const { tenantId, ...args } = call.args;
    const result = await TOOLS[call.name](args, { user });

The distractor \`TOOLS[call.name](call.args, { user })\` looks almost identical, and passes the model's \`tenantId\` through.

### Common mistakes

- Ordering by visual similarity instead of by dependency.
- Missing a distractor that differs by one identifier (\`call.args\` versus \`args\`).
- Putting the cleanup (cancel, delete in-flight entry) after a \`throw\` where it can never run.
- Treating guard order as cosmetic: it decides which error a caller sees and what an attacker can learn.
`, [
  parsonsEx({
    slug: 'parsons-lab-dispatch',
    title: 'A guarded tool dispatcher',
    prompt: 'Arrange the dispatcher: refuse tools outside this feature\'s allowlist first, then drop the model-supplied tenant before calling the tool.',
    lines: [
      'async function dispatch(call, user) {',
      "  if (!FEATURE_TOOLS.includes(call.name)) return { ok: false, error: 'tool not allowed' };",
      '  const { tenantId, ...args } = call.args;',
      '  const result = await TOOLS[call.name](args, { user });',
      '  return { ok: true, result };',
      '}',
    ],
    distractors: ['  const result = await TOOLS[call.name](call.args, { user });'],
    hints: ['Nothing may run before the allowlist check.', 'The tool call must use the cleaned arguments.'],
    explanation: 'Guard, clean, call, return. The distractor passes `call.args` straight through, so a model that was told to send `tenantId: "globex"` would have it reach the tool.',
    skills: ['authorization'],
  }),
  parsonsEx({
    slug: 'parsons-lab-search',
    title: 'Tenant-scoped retrieval',
    prompt: 'Arrange the search pipeline so only the user\'s tenant is ranked and weak matches are dropped before the top k are taken.',
    lines: [
      'const hits = chunks',
      '  .filter((c) => c.tenantId === user.tenantId)',
      '  .map((c) => ({ c, score: dot(c.vector, query) }))',
      '  .filter((h) => h.score >= minScore)',
      '  .sort((a, b) => b.score - a.score)',
      '  .slice(0, k);',
    ],
    distractors: ['  .filter((h) => h.c.tenantId === req.body.tenantId)'],
    hints: ['Each line uses the shape the previous line produced: chunks, then scored hits.', 'The tenant must come from the signed-in user.'],
    explanation: 'Filter by tenant, score, drop weak matches, sort, then slice. The distractor reads the tenant from the request body, which any client can set.',
    skills: ['authorization'],
  }),
  parsonsEx({
    slug: 'parsons-lab-budget',
    title: 'Reserve, call, settle or cancel',
    prompt: 'Arrange the handler that reserves the estimated cost, calls the model, settles the real cost on success and releases the reservation on failure.',
    lines: [
      'async function draftWithBudget(budget, client, user, request) {',
      '  const id = budget.reserve(user.id, currentMonth(), estimateMicros(request));',
      "  if (!id) return { status: 429, body: { error: 'monthly AI budget reached' } };",
      '  try {',
      '    const result = await client.complete(request);',
      '    budget.settle(id, costMicros(result.usage, PRICE));',
      '    return { status: 200, body: { draft: result.text } };',
      '  } catch (err) {',
      '    budget.cancel(id);',
      '    throw err;',
      '  }',
      '}',
    ],
    hints: ['The reservation must exist before the model is called.', 'In the `catch`, release first: nothing after a `throw` runs.'],
    explanation: 'Reserving before the call closes the concurrency gap, settling replaces the estimate with the real cost, and cancelling on failure gives the reservation back. A `cancel` placed after `throw err` would never run, leaving the user\'s budget permanently reduced.',
    skills: ['cost-modeling'],
  }),
  parsonsEx({
    slug: 'parsons-lab-sse-consumer',
    title: 'Consume an SSE stream',
    prompt: 'Arrange the consumer loop: buffer each chunk, handle every complete event, and stop at `[DONE]`.',
    lines: [
      'for await (const chunk of chunks) {',
      '  buffer += chunk;',
      '  let at;',
      "  while ((at = buffer.indexOf('\\n\\n')) !== -1) {",
      '    const event = parseSseEvent(buffer.slice(0, at));',
      '    buffer = buffer.slice(at + 2);',
      "    if (event.data === '[DONE]') return text;",
      '    text += JSON.parse(event.data).delta;',
      '  }',
      '}',
    ],
    distractors: ["  for (const block of chunk.split('\\n\\n')) {"],
    hints: ['The chunk is appended to the buffer before anything is parsed.', 'Check for `[DONE]` before parsing the data as JSON.'],
    explanation: 'Append, then drain complete events from the buffer, keeping the remainder. Checking `[DONE]` before `JSON.parse` matters because `[DONE]` is not JSON. The distractor splits each chunk on its own, the bug that breaks behind proxies.',
    skills: ['streams'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Studying with completion problems

A completion problem removes the decisive token from otherwise finished code or prose. In this course the decisive token is usually a guard or an encoding: \`hasOwn\` instead of \`in\`, \`stringify\` before writing a frame, the tenant in a filter, output tokens in a cost estimate.

Read the whole snippet first and decide what the blank must *achieve*, then which token achieves it. Read the line back with your answer in place.

### Worked example

    if (!Object.___(tools, call.name)) return { ok: false, error: 'tool not allowed' };

The blank must answer "is this name one of *our* tools?". \`call.name in tools\` would also say yes for \`toString\` and \`constructor\`, which every object inherits, so the right token is \`hasOwn\`: it looks only at the object's own keys. Read back: "if tools does not have its own property named call.name, refuse".

### Common mistakes

- Filling the blank with a token that works for the happy path but not for hostile input.
- Choosing \`in\` or a truthiness check where an own-property check is needed.
- In prose blanks, writing a near-synonym that changes the meaning ("filter after" for "filter before").
- Not reading the completed line back.
`, [
  fillEx({
    slug: 'fill-lab-hasown',
    prompt: 'Complete the guard so inherited names such as `toString` are never treated as tools.',
    template: "if (!Object.___(tools, call.name)) return { ok: false, error: 'tool not allowed' };",
    blanks: [['hasOwn']],
    hints: ['Which `Object` method looks only at the object\'s own keys?'],
    explanation: '`Object.hasOwn` ignores the prototype chain, so a model asking for `constructor` or `toString` is refused instead of reaching an inherited function.',
  }),
  fillEx({
    slug: 'fill-lab-frame',
    prompt: 'Complete the SSE frame so a line break inside the model text cannot break the framing.',
    template: "res.write('event: delta\\ndata: ' + JSON.___({ text: delta }) + '\\n\\n');",
    blanks: [['stringify']],
    hints: ['Encode the payload so newlines become the two characters backslash and n.'],
    explanation: '`JSON.stringify` escapes newlines inside strings, so the payload stays on one `data:` line and a blank line in the model text cannot end the event early.',
  }),
  fillEx({
    slug: 'fill-lab-retrieval',
    mode: 'text',
    prompt: 'Complete the retrieval rules.',
    template: 'Filter chunks by ___ before ranking them. Drop matches below a minimum ___. If nothing is left, do not call the ___ at all.',
    blanks: [['tenant', 'tenant id', 'tenantId'], ['score', 'similarity', 'similarity score'], ['model', 'llm']],
    hints: ['One rule is about authorization, one about relevance, one about cost and honesty.'],
    explanation: 'Tenant first keeps other customers\' text out; a threshold keeps irrelevant chunks out; skipping the model when nothing matches avoids a confident answer with no source.',
  }),
  fillEx({
    slug: 'fill-lab-cost',
    mode: 'text',
    prompt: 'Complete the cost formula.',
    template: 'Cost = input tokens × input price + ___ tokens × output price, with prices quoted per ___ tokens.',
    blanks: [['output', 'completion'], ['million', '1m', '1,000,000', '1000000']],
    hints: ['Both directions are billed, and prices are usually quoted per a large round number of tokens.'],
    explanation: 'Input and output are billed separately, output usually at a higher price, and quoting per million tokens means tokens × price gives micro-dollars.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Studying with spot-the-bug

Each snippet has one defect that a demo would not show: it works for one tenant, one chunk boundary, one well-formed reply. The prompt describes the **symptom**. Work backwards: what input produces it, and which line is the first place the code goes wrong? The line where the error surfaces is often not the line that causes it.

Two of these are proven by real runs: the explanation shows the fix as a diff, and the build checked that the buggy version prints the symptom and the fixed one does not.

### Worked example

Symptom: *"Globex users see Acme's refund policy."* Inputs: two tenants, same question. Trace: the first call (Acme) stores an answer; the second (Globex) finds an entry and returns it. Which line decided that the two requests were "the same"? The key:

    const key = question;            // the tenant is missing

The return line is where the wrong answer *surfaces*; the key line is where it is *caused*.

### Common mistakes

- Clicking the line where the wrong value is returned instead of where it was made.
- Assuming the model misbehaved, when the code would fail with any reply.
- Ignoring the symptom's details ("only small tenants", "only behind the proxy", "only long chats"); they point at the cause.
- Checking only the happy path in your head: try the hostile input too.
`, [
  await spotFix({
    slug: 'spot-lab-cache-tenant',
    title: 'Two tenants, one answer',
    prompt: 'Two tenants ask the same question. The driver prints `acme policy` twice; the second answer should be `globex policy`. Click the line that causes it.',
    code: code`
      const cache = new Map();
      async function answer(tenantId, question, ask) {
        const key = question;
        if (cache.has(key)) return cache.get(key);
        const text = await ask(tenantId, question);
        cache.set(key, text);
        return text;
      }
    `,
    fixed: code`
      const cache = new Map();
      async function answer(tenantId, question, ask) {
        const key = JSON.stringify([tenantId, question]);
        if (cache.has(key)) return cache.get(key);
        const text = await ask(tenantId, question);
        cache.set(key, text);
        return text;
      }
    `,
    check: {
      driver: "const ask = async (tenant) => tenant + ' policy';\n(async () => { console.log(await answer('acme', 'refunds?', ask)); console.log(await answer('globex', 'refunds?', ask)); })();",
      buggy: 'acme policy\nacme policy',
      fixed: 'acme policy\nglobex policy',
    },
    hints: ['What does the key leave out that the answer depends on?'],
    explanation: 'The answer depends on the tenant, but the key is the question alone, so the first tenant to ask fills the entry for everyone. The key must include the tenant (and, in real code, the model and instructions too).',
    skills: ['caching', 'authorization'],
  }),
  await spotFix({
    slug: 'spot-lab-retry-400',
    title: 'Three calls for a bad request',
    prompt: 'A request the provider rejects with `400` is sent three times. The driver prints `bad request 3`; it should print `bad request 1`. Click the line that causes it.',
    code: code`
      async function callWithRetry(call, maxAttempts) {
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            return await call();
          } catch (err) {
            if (attempt === maxAttempts) throw err;
          }
        }
      }
    `,
    fixed: code`
      async function callWithRetry(call, maxAttempts) {
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            return await call();
          } catch (err) {
            if (attempt === maxAttempts || !(err.status === 429 || err.status >= 500)) throw err;
          }
        }
      }
    `,
    check: {
      driver: "let calls = 0;\nconst bad = async () => { calls++; throw Object.assign(new Error('bad request'), { status: 400 }); };\ncallWithRetry(bad, 3).catch((e) => console.log(e.message, calls));",
      buggy: 'bad request 3',
      fixed: 'bad request 1',
    },
    hints: ['Which errors does this loop decide not to retry?'],
    explanation: 'The only reason to stop is running out of attempts, so every error is retried, including a 400 that will fail identically each time. The guard must also give up when the error is not retryable.',
    skills: ['reliability', 'debugging'],
  }),
  spotEx({
    slug: 'spot-lab-raw-frame',
    title: 'Replies cut at the first line break',
    prompt: 'The browser shows streamed replies only up to their first blank line; the rest is missing or arrives as a broken event. Click the line that causes it.',
    code: code`
      app.get('/drafts/:id/stream', sse, async (req, res) => {
        const stream = await model.stream(await buildDraftRequest(req.user, req.params.id));
        req.on('close', () => stream.cancel());
        for await (const delta of stream) {
          res.write('data: ' + delta + '\\n\\n');
        }
        res.end('event: done\\ndata: {}\\n\\n');
      });
    `,
    bugLines: [5],
    hints: ['What happens to the framing when `delta` itself contains a newline?'],
    explanation: 'The delta is written raw, so a newline inside it ends the `data:` line and a blank line ends the event early. Encoding the payload, `"data: " + JSON.stringify({ text: delta })`, keeps any text on one line.',
    skills: ['sse-protocol', 'debugging'],
  }),
  spotEx({
    slug: 'spot-lab-link-check',
    title: 'A look-alike link',
    prompt: 'An assistant reply containing `https://help.acme.test.attacker.test/login` was rendered as a clickable link in the agent dashboard. Click the line that allowed it.',
    code: code`
      export function renderLink(text, url) {
        const allowed = url.startsWith('https://help.acme.test');
        if (!allowed) return escapeHtml(text);
        return '<a href="' + escapeHtml(url) + '">' + escapeHtml(text) + '</a>';
      }
    `,
    bugLines: [2],
    hints: ['Which part of the URL is actually the host?'],
    explanation: 'A prefix check accepts any host that merely starts with the allowed name, and also `https://help.acme.test@attacker.test/`. Parse the URL and compare `new URL(url).hostname` exactly, plus the protocol.',
    skills: ['injection-defense', 'debugging'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Studying with matching

Matching builds the links between ideas: a term and what it means, a symptom and its cause, a setting and what it controls. It works best when you produce the answer for each left item **before** looking at the right column, then use the list to check.

In this course most production bugs announce themselves with a recognisable symptom, so symptom-to-cause matching is the most useful drill: it is what you do in the first five minutes of an incident.

### Worked example

Left: *"Small tenants get 'no sources found'."* Before looking: "Something limits results before the tenant filter runs: a global top-k." Then find the right-hand item that says so. If you are torn between two items, ask which one explains *all* of the symptom: "only small tenants" rules out a broken index, which would hurt everyone.

    // global top-k, then filter: the cause
    rank(allChunks).slice(0, k).filter(byTenant)

### Common mistakes

- Matching by shared words instead of by meaning.
- Settling the easy pairs and guessing the rest, instead of reasoning out each one.
- Ignoring the qualifiers in a symptom ("only", "after a deploy", "in long chats").
- Treating the last pair as free: if it does not fit, an earlier pair is wrong.
`, [
  matchEx({
    slug: 'match-lab-terms',
    prompt: 'Match each term with what it means.',
    pairs: [
      ['Server-Sent Events', 'Text events streamed over one HTTP response'],
      ['Tool calling', 'The model names a tool and gives JSON arguments'],
      ['Embedding', 'A vector that represents a text\'s meaning'],
      ['Indirect prompt injection', 'Instructions hidden in content the model reads'],
      ['Golden set', 'Fixed inputs with known-good expectations'],
    ],
    hints: ['Two are about how the model talks to your code; one is about measurement.'],
    explanation: 'These five terms are the shared vocabulary of LLM features, and every provider and library uses them, whatever its field names are.',
  }),
  matchEx({
    slug: 'match-lab-symptoms',
    prompt: 'Match each production symptom with its most likely cause.',
    pairs: [
      ['Half-finished summaries saved as if complete', 'The stop reason was not checked'],
      ['Occasional JSON parse errors behind a proxy', 'No buffer across SSE chunks'],
      ['Small tenants get no sources', 'Top-k taken before the tenant filter'],
      ['The bot forgets its format in long chats', 'Truncation dropped the system message'],
      ['Two drafts for one click', 'No idempotency key on the endpoint'],
    ],
    hints: ['Each symptom has a qualifier that points to its cause.'],
    explanation: 'Each symptom maps to one lesson of the course: completeness checks, stream buffering, tenant-scoped retrieval, history truncation and idempotency.',
  }),
  matchEx({
    slug: 'match-lab-settings',
    prompt: 'Match each setting with what it controls.',
    pairs: [
      ['`temperature: 0`', 'Requests repeatable enough to cache'],
      ['`maxTokens`', 'An upper bound on a reply\'s cost'],
      ['`minScore`', 'Drops weak retrieval matches'],
      ['`minVotes`', 'Keeps thin feedback out of the flags'],
      ['`maxAttempts`', 'Caps retries and repair rounds'],
    ],
    hints: ['Each limit bounds a different kind of risk: cost, noise, relevance or loops.'],
    explanation: 'Every loop, budget and threshold in an LLM feature needs an explicit limit; these are the ones this course used, one per module.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Studying with worked examples

A worked example shows an expert solution one step at a time, and asks you to predict each next step before revealing it. Prediction is the point: a wrong guess shows you exactly which decision you would have got wrong in a real design.

These three examples combine the whole course: an end-to-end feature request, a cost incident, and choosing between synchronous, streamed and background calls.

### Worked example

Before revealing a step, commit to an answer and a reason. For instance: *"A feature takes 6 seconds to generate. Synchronous, streamed, or background?"* Reason: "6 seconds of generation, but the user is waiting for the text and can start reading at once: stream it." Then reveal. If the step says the same with a better reason, note the reason.

    6.6 s total = 0.6 s to first token + 300 tokens / 50 per second

### Common mistakes

- Revealing the next step without committing to a prediction.
- Predicting the answer but not the reason, so the same mistake returns in a new context.
- Skimming the final step, which usually summarises the decision rule worth remembering.
- Treating a checkpoint as a quiz on words rather than on the design decision it represents.
`, [
  stepsEx({
    slug: 'worked-lab-end-to-end',
    title: 'Worked example: "suggest a reply" end to end',
    prompt: 'Build `POST /tickets/:id/suggest-reply` for a multi-tenant help desk. Predict each next decision.',
    steps: [
      {
        text: 'The handler has the session user and a ticket id. The suggestion should use the tenant\'s help-center articles.',
        question: 'What happens first?',
        options: [
          'Load the ticket within the user\'s tenant, or 404',
          'Embed the ticket text and search all articles',
          'Call the model with the ticket to save time',
          'Check the cache with the ticket id as the key',
        ],
        answer: 0,
      },
      {
        text: 'Authorization first: a ticket outside the tenant is a 404, before any cost is spent or any text leaves your system. Then retrieve articles **filtered by the user\'s tenant**, with a minimum score, and build the request.',
        question: 'Where do the ticket body and the articles go?',
        options: [
          'In the system instructions, so the model trusts them',
          'In the user message, numbered for citations',
          'In an assistant message, as earlier context',
          'In the tool definitions the model can call',
        ],
        answer: 1,
      },
      {
        text: 'Both are untrusted text, so they go in the **user** message, articles numbered `[1]`, `[2]`. The call runs with a timeout, bounded retries on 429/5xx, and a `maxTokens` cap. The model is asked for JSON: `{ "reply": "...", "citations": [1] }`.',
        question: 'The JSON arrives. What happens before the agent sees the suggestion?',
        options: [
          'It is shown directly; the model was told the format',
          'It is validated, citations checked, then escaped',
          'It is stored first and validated later in a job',
          'It is sent to a second model to double-check it',
        ],
        answer: 1,
      },
      {
        text: 'Validate the shape (repair once if needed), drop citations that refer to articles you did not send, and render the reply **escaped** in the dashboard. Log the request id, prompt version, model, tokens, latency and outcome, with no customer text. Every module of the course shows up in one endpoint.',
      },
    ],
    hints: ['Authorization, trust boundaries, reliability, validation, output encoding, logging: in that order.'],
    explanation: 'An LLM feature is an ordinary endpoint with one unusual dependency. Treating the model\'s input and output with the same discipline as any untrusted request body is what keeps it safe and debuggable.',
    skills: ['system-design', 'authorization'],
  }),
  stepsEx({
    slug: 'worked-lab-cost-spike',
    title: 'Worked example: the bill tripled overnight',
    prompt: 'The provider dashboard shows spend tripled after Tuesday\'s release. Investigate.',
    steps: [
      {
        text: 'Request count is flat. Average output tokens are flat. Average **input** tokens per request went from 1,800 to 5,600.',
        question: 'Which change is the most likely cause?',
        options: [
          'The provider raised its output price',
          'Prompts started including more context',
          'Users began asking much longer questions',
          'The cache started serving stale replies',
        ],
        answer: 1,
      },
      {
        text: 'Flat request count and flat output with a 3× input means each prompt got bigger. The release diff shows chat history is no longer truncated: a refactor moved `fitHistory` out of the call path. The cache hit rate also dropped from 35% to 0%.',
        question: 'What most likely broke the cache in the same release?',
        options: [
          'The cache key now includes a per-request trace id',
          'The model became slower at answering questions',
          'The TTL was raised from one hour to one day',
          'Tenants started asking each other\'s questions',
        ],
        answer: 0,
      },
      {
        text: 'A key built from the whole request picked up the new `traceId` field, so no two keys match. Both fixes are small: restore truncation, and build the key from the explicit list of output-affecting fields. Add a cost-per-request alert so the next regression shows up in hours, not on the invoice.',
      },
    ],
    hints: ['Separate the three factors: request count, input tokens, output tokens.'],
    explanation: 'Cost incidents decompose into count × tokens × price. Here the token count per request rose (no truncation) and the cache stopped absorbing repeats (a noisy key), both from one refactor. Monitoring cost per request, not just total spend, catches this early.',
    skills: ['cost-modeling', 'caching'],
  }),
  stepsEx({
    slug: 'worked-lab-sync-stream-job',
    title: 'Worked example: sync, stream or background job?',
    prompt: 'Choose how each of three features calls the model.',
    steps: [
      {
        text: 'Feature 1: classify a new ticket\'s category when it is created. About 20 output tokens, under a second.',
        question: 'How should it call the model?',
        options: [
          'Synchronously, or in a job right after the save',
          'Streamed to the browser token by token',
          'As a nightly batch for all new tickets',
          'From the browser, to spare the server',
        ],
        answer: 0,
      },
      {
        text: 'A short, fast, structured answer does not need streaming. Many teams classify in a background job right after the save, so ticket creation never waits on the provider; doing it synchronously is acceptable when the result is needed immediately. Feature 2: draft a reply for an agent: about 300 tokens, around 6 seconds.',
        question: 'How should the draft reach the agent?',
        options: [
          'Synchronously, with a spinner for six seconds',
          'Streamed over SSE as the tokens are generated',
          'Emailed to the agent once it has finished',
          'Generated nightly for every open ticket',
        ],
        answer: 1,
      },
      {
        text: 'The agent is waiting and can start reading after 0.6 seconds, so stream it, and cancel upstream if they close the tab. Feature 3: the monthly account review, 40 to 90 seconds of generation.',
        question: 'How should the monthly review run?',
        options: [
          'Streamed, since streaming handles any length',
          'As a background job the browser polls for',
          'Synchronously with a 120-second HTTP timeout',
          'Split into 30 parallel synchronous requests',
        ],
        answer: 1,
      },
      {
        text: 'A minute-long call should not hold an HTTP request open: record a job, let a worker call the model (with retries and rate limits), store the report and notify or let the browser poll. The rule: under a second, call it; seconds with a reader waiting, stream it; tens of seconds, make it a job.',
      },
    ],
    hints: ['Estimate the time first: time to first token plus tokens divided by speed.'],
    explanation: 'The right call style follows from latency and from whether a person is waiting. Estimating generation time first turns an architectural argument into arithmetic.',
    skills: ['system-design', 'background-jobs'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
