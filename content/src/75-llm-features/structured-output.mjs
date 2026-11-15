import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { ref, t, has, S, SA, FAKE } from './_local.mjs';

const M = 'structured-output';

const TRIAGE_SCHEMA = {
  type: 'object',
  required: ['category', 'priority', 'summary'],
  additionalProperties: false,
  properties: {
    category: { type: 'string', enum: ['bug', 'billing', 'other'] },
    priority: { type: 'integer', minimum: 1, maximum: 3 },
    summary: { type: 'string', minLength: 1, maxLength: 20 },
    tags: { type: 'array', maxItems: 2, items: { type: 'string', maxLength: 5 } },
  },
};

// ---------------------------------------------------------------- Lesson 1: asking for JSON and checking it
const jsonSchemas = lesson('json-schemas', 'Asking for JSON and Checking It', `
## Structured output is still untrusted input

Most LLM features in a CRUD app do not show prose. They turn text into **fields**: a ticket's category and priority, the action items in a meeting note, the filters in "show me unpaid invoices from March". Your code then stores or acts on those fields, so it needs JSON with a known shape.

Providers offer increasingly strong ways to ask for it:

| Technique | What you get |
|---|---|
| Instructions only ("reply with JSON") | usually JSON, sometimes wrapped in prose or a code fence |
| **JSON mode** | syntactically valid JSON, but any shape |
| **Structured outputs** / schema-constrained decoding | JSON that follows a schema you send, on providers and models that support it |
| **Tool (function) calling** | the model returns a tool name and JSON *arguments* matching the tool's schema |

None of these removes validation from your side. Even a schema-shaped reply can contain a priority your product does not use, a summary that is technically a string but empty, an id that does not exist, or an assignee who is not on the team. Treat the reply exactly like a request body from an anonymous client: **parse, validate, then use**.

### Worked example: a triage validator

~~~js
const CATEGORIES = ['bug', 'billing', 'account', 'other'];
function validateTriage(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return ['expected an object'];
  const errors = [];
  if (!CATEGORIES.includes(value.category)) errors.push('category must be one of bug, billing, account, other');
  if (!Number.isInteger(value.priority) || value.priority < 1 || value.priority > 3) errors.push('priority must be an integer from 1 to 3');
  // ... summary, unknown keys
  return errors;
}
~~~

Line by line: the first guard rejects \`null\` and arrays, both of which \`typeof\` calls \`"object"\`. \`includes\` against a fixed list is an enum check. \`Number.isInteger\` rejects \`2.5\`, \`"2"\` and \`NaN\` in one call, where \`typeof x === "number"\` would accept two of them. Returning a **list** of errors, not a boolean, matters in the next lesson: the errors are what you send back to the model when you ask it to repair its answer.

A small schema description, the same shape as JSON Schema's core keywords (\`type\`, \`properties\`, \`required\`, \`enum\`, \`minimum\`, \`maxLength\`, \`items\`, \`additionalProperties\`), lets one validator serve every feature. In production you might use a schema library; this course hand-rolls a subset so you can see every rule.

### Common mistakes

- \`JSON.parse\` and go: no check that the fields exist, have the right type or are in range.
- Trusting JSON mode or a schema to enforce business rules (valid ids, members of this tenant, allowed transitions).
- \`typeof priority === "number"\` instead of an integer check, so \`2.5\` reaches the database.
- Silently ignoring unknown keys that a later refactor starts reading, instead of rejecting or stripping them on purpose.
- Parsing with a regex that grabs from the first \`{\` to the last \`}\` and never checks that the result is one object.
`, [
  quiz({
    slug: 'quiz-json-mode',
    prompt: 'Your provider\'s JSON mode guarantees syntactically valid JSON. What do you still have to check yourself?',
    options: [
      'Only that the reply is not empty',
      'The shape, the types and the business rules',
      'Nothing, because JSON mode also checks types',
      'Only that the text length is under the cap',
    ],
    answer: 1,
    hints: ['Valid JSON can still be `{"priority": 9}`.'],
    explanation: 'JSON mode fixes syntax, not meaning. The reply can have missing or extra fields, wrong types, values outside your enum, or ids that do not exist. All of that is your validator\'s job, exactly as for a request body.',
    skills: ['crud-validation'],
  }),
  typedFlashcard({
    slug: 'card-json-parse-error',
    front: 'What error type does `JSON.parse` throw on text that is not valid JSON?',
    back: '`SyntaxError`.',
    accept: ['SyntaxError'],
    explanation: 'Catch it around the parse only, so a bug elsewhere is not mistaken for a bad model reply.',
  }),
  matchEx({
    slug: 'match-output-modes',
    prompt: 'Match each way of asking for structured output with what it actually guarantees.',
    pairs: [
      ['"Reply with JSON" in the instructions', 'Nothing: the reply may include prose or fences'],
      ['JSON mode', 'Valid JSON syntax, in any shape'],
      ['Schema-constrained structured output', 'The schema shape, but not your business rules'],
      ['Tool calling', 'A tool name plus JSON arguments to check'],
    ],
    hints: ['Each step up adds one guarantee; none of them knows your product\'s rules.'],
    explanation: 'Each technique narrows what can come back, and the stronger ones fail less often, which saves repair calls. None of them checks that an assignee is a team member or an order belongs to this tenant, so validation stays in your code.',
  }),
  stepsEx({
    slug: 'worked-triage-validate',
    title: 'Worked example: validating a triage reply',
    prompt: 'The model classified a ticket. Validate its reply one rule at a time.',
    steps: [
      {
        text: 'The reply text is `{"category":"Bug","priority":"2","summary":"Login page 500s","confidence":0.92}`. It parses. The allowed categories are `bug`, `billing`, `account`, `other`.',
        question: 'Does the category pass the enum check?',
        options: [
          'Yes, it matches ignoring case',
          'No, "Bug" is not in the list',
          'Yes, any string is fine here',
          'No, it should be a number',
        ],
        answer: 1,
      },
      {
        text: '`"Bug"` is not `"bug"`. You may decide to normalise case on purpose (a documented, safe coercion), but an exact check rejects it. Next: `priority` is the string `"2"`.',
        question: 'What does `Number.isInteger("2")` return?',
        options: ['`true`', '`false`', '`2`', 'It throws a TypeError'],
        answer: 1,
      },
      {
        text: '`false`: `Number.isInteger` never converts its argument, so strings fail. The summary is a non-empty string under 200 characters, so it passes. The reply also has a key nobody asked for: `confidence`.',
        question: 'What should the validator do with `confidence`?',
        options: [
          'Store it in a new column next time',
          'Report it as an unknown key',
          'Ignore it; extra data is harmless',
          'Rename it to priority and retry',
        ],
        answer: 1,
      },
      {
        text: 'Report it. Unknown keys are either a sign the model misunderstood the format, or a field someone will start reading later without validating. The final error list is: category not allowed, priority not an integer, unknown key `confidence`. That list is what the repair step sends back.',
      },
    ],
    hints: ['Check every rule and collect all the errors, not just the first.'],
    explanation: 'Collecting every error in one pass gives the repair prompt everything it needs at once. Exact checks plus a deliberate list of safe coercions (if any) are easier to reason about than a validator that quietly fixes things.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-enum-check',
    prompt: 'Complete the two checks: the category must be one of the allowed values, and the priority must be a whole number.',
    template: `if (!CATEGORIES.___(value.category)) errors.push('bad category');
if (!Number.___(value.priority) || value.priority < 1 || value.priority > 3) errors.push('bad priority');`,
    blanks: [['includes'], ['isInteger', 'isSafeInteger']],
    hints: ['One array method that answers "is this value in the list?", one `Number` method that rejects 2.5 and "2".'],
    explanation: '`includes` is an exact (===) membership test, and `Number.isInteger` accepts only numbers with no fractional part, without converting strings.',
  }),
  fnEx({
    slug: 'extract-json',
    title: 'Pull one JSON object out of a reply',
    prompt: 'Export `extractJson(text)`. Models sometimes wrap JSON in prose or a Markdown code fence. Return the parsed **object**, or `null`:\n\n1. If the text contains a fenced block (three backticks, optionally followed by `json`), use only the content of the first such block.\n2. Take the substring from the first `{` to the last `}` of that text, and `JSON.parse` it.\n3. Return `null` if there is no such substring or it does not parse.\n\nNever throw.',
    fn: 'extractJson',
    starter: S('extractJson(text)'),
    solution: `export function extractJson(text) {
  const fenced = /\`\`\`(?:json)?\\s*([\\s\\S]*?)\`\`\`/i.exec(text);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start === -1 || end < start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    return null;
  }
}`,
    cases: [
      { args: ['{"category":"bug","priority":2}'], expect: { category: 'bug', priority: 2 } },
      { args: ['Sure! Here is the result:\n{"a": 1}\nLet me know if you need more.'], expect: { a: 1 } },
      { args: ['```json\n{"a": {"b": [1, 2]}}\n```'], expect: { a: { b: [1, 2] } }, label: 'fenced, nested' },
      { args: ['Use {curly} braces like this:\n```\n{"ok": true}\n```'], expect: { ok: true }, label: 'the fence wins over braces in the prose' },
      { args: ['no json here'], expect: null, label: 'edge: no braces' },
      { args: ['{"a": 1'], expect: null, label: 'edge: cut off mid-object' },
      { args: ['{"a": 1} and also {"b": 2}'], expect: null, label: 'two objects are ambiguous' },
      { args: ['[1, 2, 3]'], expect: null, label: 'edge: a JSON array holds no object' },
      { args: ['{not: json}'], expect: null, label: 'braces that do not parse' },
    ],
    hints: ['Find the fence with a regex and a lazy capture group `([\\s\\S]*?)`.', 'Take `indexOf("{")` and `lastIndexOf("}")`, then wrap only `JSON.parse` in `try` and return `null` from the `catch`.'],
    explanation: 'Extraction is a convenience layer, not a validator: it only finds one candidate object and refuses anything ambiguous. Two objects in one reply return `null` rather than guessing, because a guess is how the wrong record gets saved. Validation of the fields comes next.',
    skills: ['text-parsing', 'error-handling'],
  }),
  fnEx({
    slug: 'validate-triage',
    title: 'Validate a triage reply',
    reviewOf: ref(M, 'json-schemas', 'schema-validator'),
    prompt: 'Export `validateTriage(value)`, returning an array of error strings (empty when valid). If `value` is not a plain object (including `null` and arrays), return exactly `["expected an object"]`. Otherwise check, in this order:\n\n1. `category` is one of `bug`, `billing`, `account`, `other`, else `"category must be one of bug, billing, account, other"`;\n2. `priority` is an integer from 1 to 3, else `"priority must be an integer from 1 to 3"`;\n3. `summary` is a string whose trimmed length is 1 to 200, else `"summary must be 1 to 200 characters"`;\n4. then, for each other key in the object\'s own key order, `"unknown key: <key>"`.',
    fn: 'validateTriage',
    starter: S('validateTriage(value)'),
    solution: `const CATEGORIES = ['bug', 'billing', 'account', 'other'];
const KNOWN = ['category', 'priority', 'summary'];

export function validateTriage(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return ['expected an object'];
  const errors = [];
  if (!CATEGORIES.includes(value.category)) errors.push('category must be one of bug, billing, account, other');
  if (!Number.isInteger(value.priority) || value.priority < 1 || value.priority > 3) errors.push('priority must be an integer from 1 to 3');
  const summary = typeof value.summary === 'string' ? value.summary.trim() : '';
  if (summary.length < 1 || summary.length > 200) errors.push('summary must be 1 to 200 characters');
  for (const key of Object.keys(value)) if (!KNOWN.includes(key)) errors.push('unknown key: ' + key);
  return errors;
}`,
    cases: [
      { args: [{ category: 'bug', priority: 2, summary: 'Login page returns 500' }], expect: [] },
      { args: [{ category: 'Bug', priority: '2', summary: 'x', confidence: 0.9 }], expect: ['category must be one of bug, billing, account, other', 'priority must be an integer from 1 to 3', 'unknown key: confidence'] },
      { args: [null], expect: ['expected an object'], label: 'edge: null' },
      { args: [[{ category: 'bug' }]], expect: ['expected an object'], label: 'edge: an array' },
      { args: [{ category: 'other', priority: 2.5, summary: 'ok' }], expect: ['priority must be an integer from 1 to 3'], label: 'a fractional priority' },
      { args: [{ category: 'billing', priority: 3, summary: '   ' }], expect: ['summary must be 1 to 200 characters'], label: 'whitespace-only summary' },
      { args: [{ category: 'account', priority: 1, summary: 'a'.repeat(200) }], expect: [], label: 'boundary: exactly 200 characters' },
      { args: [{ category: 'bug', priority: 4, summary: 'ok' }], expect: ['priority must be an integer from 1 to 3'], label: 'boundary: priority 4' },
      { args: [{ category: 'account', priority: 0, summary: 'a'.repeat(201) }], expect: ['priority must be an integer from 1 to 3', 'summary must be 1 to 200 characters'], label: 'boundaries: priority 0, 201 characters' },
      { args: [{}], expect: ['category must be one of bug, billing, account, other', 'priority must be an integer from 1 to 3', 'summary must be 1 to 200 characters'], label: 'edge: empty object' },
    ],
    hints: ['Handle the "not an object" case first and return early.', 'Use `Number.isInteger` for the priority, and loop over `Object.keys(value)` last for unknown keys.'],
    explanation: 'Each rule is one line and one message, checked in a fixed order so the error list is deterministic, which also makes the repair prompt and your logs stable. Unknown keys are reported rather than ignored, so a misunderstanding of the format shows up immediately.',
    skills: ['crud-validation', 'type-narrowing'],
  }),
  spotEx({
    slug: 'spot-fractional-priority',
    title: 'Priority 2.5',
    prompt: 'A ticket was saved with `priority: 2.5` from a model reply, and the SLA report crashed looking up the response time for priority 2.5. Click the line that let it through.',
    code: code`
      export function checkTriage(value) {
        const errors = [];
        if (!CATEGORIES.includes(value.category)) errors.push('bad category');
        if (typeof value.priority !== 'number' || value.priority < 1 || value.priority > 3) errors.push('bad priority');
        if (typeof value.summary !== 'string' || !value.summary.trim()) errors.push('bad summary');
        return errors;
      }
    `,
    bugLines: [4],
    hints: ['Which numbers between 1 and 3 are not allowed priorities?'],
    explanation: '`typeof x === "number"` accepts 2.5 (and `NaN` slips past the range checks too, since every comparison with `NaN` is false). The priority is an enum of integers, so the check must be `Number.isInteger(value.priority)`.',
    skills: ['debugging', 'crud-validation'],
  }),
  quiz({
    slug: 'quiz-unknown-key',
    difficulty: 2,
    prompt: 'Your validator accepts the triage reply but notices an extra key, `"assignee": "dana"`, which your schema does not have. What is the safest default?',
    options: [
      'Save it, since the model may know the right owner',
      'Reject or strip it, and never read it unvalidated',
      'Assign the ticket to Dana and log a warning line',
      'Rename the key so it fits an existing column',
    ],
    answer: 1,
    hints: ['Who checked that "dana" is a real member of this tenant with access to the ticket?'],
    explanation: 'Fields you did not ask for were not validated by anyone. Rejecting (and repairing) or explicitly stripping them keeps the stored record to fields you check. If assignment is a real feature, add it to the schema and validate it against the tenant\'s members.',
    skills: ['crud-validation'],
  }),
  outputEx({
    slug: 'output-strict-replies',
    title: 'Which replies pass the check?',
    code: code`
      const PRIORITIES = [1, 2, 3];
      function check(text) {
        let v;
        try { v = JSON.parse(text); } catch { return 'reject: not JSON'; }
        if (v === null || typeof v !== 'object' || Array.isArray(v)) return 'reject: not an object';
        const extra = Object.keys(v).filter((k) => k !== 'category' && k !== 'priority');
        if (extra.length) return 'reject: unexpected ' + extra.join(',');
        if (!('category' in v) || !('priority' in v)) return 'reject: missing field';
        if (!['bug', 'billing'].includes(v.category)) return 'reject: category';
        if (!PRIORITIES.includes(v.priority)) return 'reject: priority';
        return 'ok ' + v.category + '/' + v.priority;
      }
      const replies = [
        '{"category":"bug","priority":2}',
        '{"category":"bug","priority":"2"}',
        '{"category":"billing","priority":1,"refund":true}',
        '{"priority":3}',
        '\`\`\`json\\n{"category":"bug","priority":1}\\n\`\`\`',
        '{"category":"Bug","priority":1}',
      ];
      for (const r of replies) console.log(check(r));
    `,
    difficulty: 2,
    hints: ['`includes` compares with strict equality, so the string "2" is not the number 2.', 'A reply wrapped in a Markdown code fence is not valid JSON until you strip the fence.'],
    explanation: 'Only the first reply passes. A numeric string is not a number, an extra `refund` field is rejected rather than trusted, a missing category is caught, the code-fenced reply fails `JSON.parse` (strip fences first, as `extract-json` does, and then still validate), and enum checks are case-sensitive. Each rejection is a case where blindly using the model\'s reply would have stored a wrong or unchecked value.',
    skills: ['llm-output-validation'],
  }),
  fnEx({
    slug: 'schema-validator',
    title: 'Challenge: a small schema validator',
    difficulty: 3,
    prompt: 'Export `validate(schema, value, path = "$")`, returning a list of error strings `"<path>: <message>"` for a subset of JSON Schema.\n\n- `type` (`object`, `array`, `string`, `integer`, `number`, `boolean`; `object` excludes `null` and arrays; `number` must be finite): on mismatch return **only** `["<path>: expected <type>"]` for that node.\n- Then, for any value: `enum` → `must be one of <values joined by ", ">`.\n- Numbers: `minimum` → `must be >= <n>`, `maximum` → `must be <= <n>`.\n- Strings: `minLength` → `shorter than <n>`, `maxLength` → `longer than <n>`.\n- Arrays: `maxItems` → `more than <n> items`; then each element against `items` at path `<path>[<i>]`.\n- Objects, in this order: each `required` key that is not an **own** property → `<path>.<key>: is required`; each key of `properties` present in the value, validated at `<path>.<key>`; if `additionalProperties` is `false`, each own key not in `properties` (in the value\'s key order) → `<path>.<key>: unexpected property`.',
    fn: 'validate',
    starter: S('validate(schema, value, path = \'$\')'),
    solution: `const TYPES = {
  object: (v) => v !== null && typeof v === 'object' && !Array.isArray(v),
  array: (v) => Array.isArray(v),
  string: (v) => typeof v === 'string',
  integer: (v) => Number.isInteger(v),
  number: (v) => typeof v === 'number' && Number.isFinite(v),
  boolean: (v) => typeof v === 'boolean',
};

export function validate(schema, value, path = '$') {
  if (schema.type && !TYPES[schema.type](value)) return [path + ': expected ' + schema.type];
  const errors = [];
  if (schema.enum && !schema.enum.includes(value)) errors.push(path + ': must be one of ' + schema.enum.join(', '));
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(path + ': must be >= ' + schema.minimum);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(path + ': must be <= ' + schema.maximum);
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(path + ': shorter than ' + schema.minLength);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push(path + ': longer than ' + schema.maxLength);
  }
  if (Array.isArray(value)) {
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(path + ': more than ' + schema.maxItems + ' items');
    if (schema.items) value.forEach((item, i) => errors.push(...validate(schema.items, item, path + '[' + i + ']')));
  } else if (TYPES.object(value)) {
    const props = schema.properties ?? {};
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) errors.push(path + '.' + key + ': is required');
    for (const [key, sub] of Object.entries(props)) if (Object.hasOwn(value, key)) errors.push(...validate(sub, value[key], path + '.' + key));
    if (schema.additionalProperties === false)
      for (const key of Object.keys(value)) if (!Object.hasOwn(props, key)) errors.push(path + '.' + key + ': unexpected property');
  }
  return errors;
}`,
    cases: [
      { args: [TRIAGE_SCHEMA, { category: 'bug', priority: 2, summary: 'Login fails', tags: ['auth'] }], expect: [] },
      { args: [TRIAGE_SCHEMA, { category: 'refund', priority: 5, summary: '' }], expect: ['$.category: must be one of bug, billing, other', '$.priority: must be <= 3', '$.summary: shorter than 1'] },
      { args: [TRIAGE_SCHEMA, {}], expect: ['$.category: is required', '$.priority: is required', '$.summary: is required'], label: 'missing required keys' },
      { args: [TRIAGE_SCHEMA, { category: 'bug', priority: 2.5, summary: 'x' }], expect: ['$.priority: expected integer'], label: 'type mismatch stops at that node' },
      { args: [TRIAGE_SCHEMA, null], expect: ['$: expected object'], label: 'edge: null is not an object' },
      { args: [TRIAGE_SCHEMA, [1]], expect: ['$: expected object'], label: 'edge: an array is not an object' },
      { args: [TRIAGE_SCHEMA, { category: 'bug', priority: 1, summary: 'x', tags: ['ok', 7, 'toolong'] }], expect: ['$.tags: more than 2 items', '$.tags[1]: expected string', '$.tags[2]: longer than 5'], label: 'array items get indexed paths' },
      { args: [TRIAGE_SCHEMA, { category: 'bug', priority: 1, summary: 'x', confidence: 0.9, constructor: 'x' }], expect: ['$.confidence: unexpected property', '$.constructor: unexpected property'], label: 'inherited names are still unexpected' },
      { args: [TRIAGE_SCHEMA, { category: 'billing', priority: 0, summary: 'a'.repeat(21) }], expect: ['$.priority: must be >= 1', '$.summary: longer than 20'], label: 'boundaries' },
      { args: [TRIAGE_SCHEMA, { category: 'billing', priority: 3, summary: 'a'.repeat(20), tags: ['abcde', 'x'] }], expect: [], label: 'boundaries: values exactly at the limits pass' },
      { args: [{ type: 'object', required: ['customer'], properties: { customer: { type: 'object', required: ['id'], properties: { id: { type: 'integer' } } } } }, { customer: {} }], expect: ['$.customer.id: is required'], label: 'nested objects' },
      { args: [{ type: 'number', minimum: 0 }, 'NaN'], expect: ['$: expected number'], label: 'strings are not numbers' },
      { args: [{ type: 'integer', enum: [1, 2], maximum: 2 }, 'many'], expect: ['$: expected integer'], label: 'a type mismatch reports nothing else for that node' },
    ],
    hints: ['Return early on a type mismatch; otherwise collect errors keyword by keyword in the listed order.', 'Recurse with a longer path for array items and object properties, and spread the child errors into your list.', 'Use `Object.hasOwn` for "is this key present" and "is this key declared": `"constructor" in {}` is `true`.'],
    explanation: 'Recursion with a growing path is the whole trick: every node is validated by the same function, and the path makes errors precise enough to send back to the model ("$.tags[1]: expected string"). `Object.hasOwn` matters for untrusted keys: a value with a key named `constructor` or `toString` must not be mistaken for a declared property.',
    skills: ['crud-validation', 'recursion'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: repair, retry or reject
const repair = lesson('repair-or-reject', 'Repair, Retry or Reject', `
## When the reply fails validation

A validator returns errors. Now you choose between three moves:

1. **Repair**: send the model its own reply plus the validation errors, and ask for a corrected version. This fixes most format slips in one extra call.
2. **Retry**: send the original request again. Useful for transport failures (lesson 2 of module 1), much less for a format problem the model repeats.
3. **Reject**: give up and take the product's fallback path: show the manual form, store nothing, or file the item for human review.

Every loop needs a **cap**: one repair attempt, rarely two. A reply that is wrong twice is usually wrong because the input is unusual, and a third call costs money without changing that.

### Worked example: the repair loop

~~~js
let messages = request.messages;
for (let attempt = 1; attempt <= maxAttempts; attempt++) {
  const result = await client.complete({ ...request, messages });
  let value, errors;
  try { value = JSON.parse(result.text); } catch { errors = ['reply is not valid JSON']; }
  if (!errors) errors = validate(value);
  if (errors.length === 0) return { ok: true, value, attempts: attempt };
  messages = [...messages,
    { role: 'assistant', content: result.text },             // what it said
    { role: 'user', content: repairText(errors) }];            // what was wrong with it
}
return { ok: false, errors, attempts: maxAttempts };
~~~

Line by line: each attempt sends the original request with the conversation so far. Only \`JSON.parse\` is inside \`try\`; a bug in \`validate\` must not be reported as "the model sent bad JSON". On failure, the model's own reply goes back as an **assistant** turn and the errors as a **user** turn, which is the conversational shape models handle best. A new array is built each time, so the caller's \`request.messages\` is never changed. When attempts run out, the caller gets the errors and decides what to do.

### Repair without trusting

Repair is for *format*, not for authority. If the reply names an assignee who is not on the team, do not ask the model to "pick a valid one" and then accept whatever comes back without checking it again: every attempt goes through the same validator. And never "fix" a reply by coercing values into range (clamping priority 9 to 3): you would store a decision nobody made.

### Common mistakes

- No attempt cap, so one unusual input loops until the rate limit stops it.
- Mutating \`request.messages\` with \`push\`, so the next feature that reuses the request starts with stale repair turns.
- Sending only "try again" without the errors: the model repeats the same mistake.
- Silent coercion (\`Number(x)\`, clamping, defaulting) that turns invalid output into plausible-looking data.
- Catching every exception around the whole loop and reporting provider outages as "invalid output".
`, [
  quiz({
    slug: 'quiz-repair-move',
    prompt: 'A reply parses but `priority` is `"high"` instead of a number from 1 to 3. This is the first attempt. What is the usual next move?',
    options: [
      'Map "high" to 1 yourself and save the record',
      'One repair call that sends back the errors',
      'Resend the original request unchanged',
      'Reject the ticket and delete it right away',
    ],
    answer: 1,
    hints: ['The model is close; it needs to know exactly what was wrong.'],
    explanation: 'A format slip on the first attempt is what repair is for: send the reply and the precise error back once. Mapping "high" yourself is a silent coercion of an unvalidated value; resending unchanged usually repeats the mistake; deleting the ticket loses the customer\'s data.',
    skills: ['error-handling'],
  }),
  flashcard({
    slug: 'card-repair-cap',
    front: 'Why does a repair loop need a small cap on attempts, usually one repair?',
    back: 'An input that fails twice usually fails because it is unusual, so more calls cost money and latency without changing the outcome. After the cap, take the product\'s fallback path.',
    explanation: 'The cap also bounds the worst case for cost estimates and rate limits.',
  }),
  stepsEx({
    slug: 'worked-repair',
    title: 'Worked example: one repair round',
    prompt: 'Follow one repair round for an action-item extractor. Predict each next step.',
    steps: [
      {
        text: 'Attempt 1 returns `{"items":[{"title":"Send invoice","due":"next Friday"}]}`. The validator says: `items[0].due must be null or a real YYYY-MM-DD date`.',
        question: 'What should the next request contain, in addition to the original messages?',
        options: [
          'Only a new user turn saying "try again"',
          'The old reply and a turn listing the errors',
          'A new system prompt that explains dates',
          'Nothing; resend the original messages',
        ],
        answer: 1,
      },
      {
        text: 'Append the model\'s reply as an `assistant` turn and a `user` turn: *"Your reply did not pass validation: - items[0].due must be null or a real YYYY-MM-DD date. Reply again with only the corrected JSON."* Attempt 2 returns `"due":"2026-11-20"`.',
        question: 'Can the code use attempt 2\'s reply directly?',
        options: [
          'Yes, since it was a repair of a checked reply',
          'No, it goes through the same validator first',
          'Yes, if the date is in the future',
          'No, repaired replies are always discarded',
        ],
        answer: 1,
      },
      {
        text: 'Every attempt is validated from scratch: the repaired reply could have broken something else. It passes, so the items are saved. Had it failed too, the loop would stop at its cap of 2 attempts.',
        question: 'Attempt 2 also fails. What does the extractor return to the caller?',
        options: [
          'The attempt-2 reply, flagged as unverified',
          'An empty list, presented as no action items',
          'A failure result carrying the last errors',
          'The attempt-1 reply, since it came first',
        ],
        answer: 2,
      },
      {
        text: 'Return a failure with the errors, and let the product decide: here, the note is saved without extracted items and the UI offers "Add action items manually". An empty list would claim the meeting had no action items, which is a different, false statement.',
      },
    ],
    hints: ['Repair changes what the model is told, never what your code trusts.'],
    explanation: 'The repair round has a fixed shape: previous reply as assistant, errors as user, re-validate, stop at the cap. Distinguishing "no items" from "could not extract items" keeps a model failure from turning into a silent data error.',
    skills: ['error-handling', 'crud-validation'],
  }),
  fnEx({
    slug: 'repair-messages',
    title: 'Build the repair turns',
    difficulty: 1,
    prompt: 'Export `buildRepairMessages(previousText, errors)`. Return two messages:\n\n1. `{ role: "assistant", content: previousText }`\n2. `{ role: "user", content }` where `content` is the line `Your reply did not pass validation:`, then one line `- <error>` for each of the **first five** errors, then (only when there are more than five) a line `- ...and <n> more`, then the line `Reply again with only the corrected JSON.` Lines are joined with `"\\n"`.',
    fn: 'buildRepairMessages',
    starter: S('buildRepairMessages(previousText, errors)'),
    solution: `export function buildRepairMessages(previousText, errors) {
  const lines = errors.slice(0, 5).map((e) => '- ' + e);
  if (errors.length > 5) lines.push('- ...and ' + (errors.length - 5) + ' more');
  const content = ['Your reply did not pass validation:', ...lines, 'Reply again with only the corrected JSON.'].join('\\n');
  return [{ role: 'assistant', content: previousText }, { role: 'user', content }];
}`,
    cases: [
      { args: ['{"priority":"high"}', ['priority must be an integer from 1 to 3']], expect: [{ role: 'assistant', content: '{"priority":"high"}' }, { role: 'user', content: 'Your reply did not pass validation:\n- priority must be an integer from 1 to 3\nReply again with only the corrected JSON.' }] },
      { args: ['x', ['a', 'b', 'c', 'd', 'e', 'f', 'g']], expect: [{ role: 'assistant', content: 'x' }, { role: 'user', content: 'Your reply did not pass validation:\n- a\n- b\n- c\n- d\n- e\n- ...and 2 more\nReply again with only the corrected JSON.' }] },
      { args: ['y', ['1', '2', '3', '4', '5']], expect: [{ role: 'assistant', content: 'y' }, { role: 'user', content: 'Your reply did not pass validation:\n- 1\n- 2\n- 3\n- 4\n- 5\nReply again with only the corrected JSON.' }], label: 'boundary: exactly five errors, no summary line' },
      { args: ['z', ['1', '2', '3', '4', '5', '6']], expect: [{ role: 'assistant', content: 'z' }, { role: 'user', content: 'Your reply did not pass validation:\n- 1\n- 2\n- 3\n- 4\n- 5\n- ...and 1 more\nReply again with only the corrected JSON.' }], label: 'boundary: six errors' },
    ],
    hints: ['`slice(0, 5)` the errors, then add the summary line only when `errors.length > 5`.'],
    explanation: 'The assistant turn shows the model what it said; the user turn says exactly what was wrong. Capping the list keeps a badly broken reply from producing a huge repair prompt, which would cost tokens and bury the important errors.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-repair-loop',
    title: 'A capped repair loop',
    prompt: 'Arrange a repair loop with at most two attempts that never changes the caller\'s request.',
    lines: [
      'async function getTriage(client, request) {',
      '  let messages = request.messages;',
      '  for (let attempt = 1; attempt <= 2; attempt++) {',
      '    const result = await client.complete({ ...request, messages });',
      '    const errors = checkTriageText(result.text);',
      '    if (errors.length === 0) return JSON.parse(result.text);',
      '    messages = [...messages, ...buildRepairMessages(result.text, errors)];',
      '  }',
      '  return null;',
      '}',
    ],
    distractors: ['    messages.push(...buildRepairMessages(result.text, errors));'],
    hints: ['The success check comes straight after validation; the repair turns are only added on failure.', 'One of the two ways to add the repair turns changes `request.messages` itself.'],
    explanation: 'Call, validate, return on success, otherwise extend the conversation and loop; after the loop, report failure. The distractor `push`es into `messages`, which on the first iteration is the caller\'s own `request.messages` array.',
  }),
  codeEx({
    slug: 'repair-loop',
    title: 'Get structured output with one repair',
    prompt: 'Export `async getStructured(client, request, validate, { maxAttempts = 2 } = {})`.\n\nOn each attempt, call `client.complete({ ...request, messages })`, starting from `request.messages`. Parse the reply text with `JSON.parse`; if that throws, the errors are `["reply is not valid JSON"]`, otherwise they are `validate(value)` (an array).\n\n- No errors: return `{ ok: true, value, attempts }`.\n- Errors and attempts left: append `{ role: "assistant", content: <reply text> }` and `{ role: "user", content: "Your reply did not pass validation:\\n- <e1>\\n- <e2>...\\nReply again with only the corrected JSON." }` (every error, one per line) and try again.\n- Errors on the last attempt: return `{ ok: false, errors, attempts: maxAttempts }`.\n\nDo not modify `request` or its messages. Let errors thrown by the client propagate.',
    starter: SA('getStructured(client, request, validate, { maxAttempts = 2 } = {})'),
    solution: code`
      export async function getStructured(client, request, validate, { maxAttempts = 2 } = {}) {
        let messages = request.messages;
        let errors = [];
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          const result = await client.complete({ ...request, messages });
          let value;
          errors = null;
          try {
            value = JSON.parse(result.text);
          } catch {
            errors = ['reply is not valid JSON'];
          }
          if (!errors) errors = validate(value);
          if (errors.length === 0) return { ok: true, value, attempts: attempt };
          const content = ['Your reply did not pass validation:', ...errors.map((e) => '- ' + e), 'Reply again with only the corrected JSON.'].join('\\n');
          messages = [...messages, { role: 'assistant', content: result.text }, { role: 'user', content }];
        }
        return { ok: false, errors, attempts: maxAttempts };
      }
    `,
    tests: (() => {
      const P = FAKE + "const check = (v) => (Number.isInteger(v.priority) ? [] : ['priority must be an integer']);\nconst base = () => ({ model: 'm', system: 'Classify.', messages: [{ role: 'user', content: 'Ticket text' }] });\n";
      return [
        t('a valid first reply needs one call', P + has('getStructured') + "const client = fakeModel(['{\"priority\":2}']); const r = await mod.getStructured(client, base(), check); assert.deepEqual(r, { ok: true, value: { priority: 2 }, attempts: 1 }); assert.equal(client.calls.length, 1);"),
        t('an invalid reply gets one repair round', P + "const client = fakeModel(['{\"priority\":\"high\"}', '{\"priority\":1}']); const r = await mod.getStructured(client, base(), check); assert.deepEqual(r, { ok: true, value: { priority: 1 }, attempts: 2 }); assert.deepEqual(client.calls[1].messages, [{ role: 'user', content: 'Ticket text' }, { role: 'assistant', content: '{\"priority\":\"high\"}' }, { role: 'user', content: 'Your reply did not pass validation:\\n- priority must be an integer\\nReply again with only the corrected JSON.' }]); assert.equal(client.calls[1].system, 'Classify.', 'keep the rest of the request');"),
        t('non-JSON replies are reported as such', P + "const client = fakeModel(['Sure! The priority is high.', '{\"priority\":3}']); const r = await mod.getStructured(client, base(), check); assert.equal(r.ok, true); assert.match(client.calls[1].messages[2].content, /- reply is not valid JSON/);"),
        t('gives up after maxAttempts with the last errors', P + "const client = fakeModel(['nope', '{\"priority\":\"x\"}', '{\"priority\":1}']); const r = await mod.getStructured(client, base(), check); assert.deepEqual(r, { ok: false, errors: ['priority must be an integer'], attempts: 2 }); assert.equal(client.calls.length, 2, 'two attempts means two calls');"),
        t('maxAttempts: 3 allows two repairs', P + "const client = fakeModel(['a', 'b', '{\"priority\":2}']); const r = await mod.getStructured(client, base(), check, { maxAttempts: 3 }); assert.deepEqual(r, { ok: true, value: { priority: 2 }, attempts: 3 }); assert.equal(client.calls[2].messages.length, 5);"),
        t('the caller\'s request is not modified', P + "const req = base(); const client = fakeModel(['bad', 'bad']); await mod.getStructured(client, req, check); assert.deepEqual(req, base()); assert.equal(client.calls[0].messages.length, 1, 'the first call must not see repair turns added later');"),
        t('provider errors propagate', P + "const client = fakeModel([new ModelError(503)]); const err = await rejects(mod.getStructured(client, base(), check)); assert.equal(err.status, 503);"),
      ];
    })(),
    hints: ['Keep a local `messages` variable that starts as `request.messages`, and rebuild it with spread each time.', 'Put only `JSON.parse` inside `try`; run `validate` afterwards.', 'The check "is this the last attempt?" is the loop condition: after the loop, return the failure.'],
    explanation: 'The loop sends the growing conversation but never edits the caller\'s array, so the first call\'s recorded messages stay as they were and the request can be reused. Separating the parse failure from validation keeps error messages honest, and leaving provider errors unhandled lets the retry layer underneath deal with them.',
    skills: ['error-handling', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-unbounded-repair',
    title: 'Forty calls for one ticket',
    prompt: 'One ticket written in a mix of three languages made the triage feature call the model **40 times in a minute** until the provider rate-limited the whole account. Click the line that allows it.',
    code: code`
      async function getTriage(client, request) {
        let messages = request.messages;
        let errors = ['not attempted yet'];
        let text;
        while (errors.length > 0) {
          text = (await client.complete({ ...request, messages })).text;
          errors = checkTriageText(text);
          messages = [...messages, ...buildRepairMessages(text, errors)];
        }
        return JSON.parse(text);
      }
    `,
    bugLines: [5],
    hints: ['What stops this loop if the model never gets the format right?'],
    explanation: 'The loop runs until the reply validates, with no attempt limit, so an input the model cannot handle loops until something external stops it. A `for` loop with a small cap (two attempts) and a failure result after it bounds both cost and latency.',
    skills: ['debugging', 'reliability'],
  }),
  matchEx({
    slug: 'match-failure-response',
    prompt: 'Match each outcome of a structured-output call with the right response.',
    pairs: [
      ['First reply is prose, not JSON', 'One repair call asking for JSON only'],
      ['Valid JSON, one field out of range', 'Repair, sending back the precise error'],
      ['Still invalid after the repair', 'Fallback: manual form or human review'],
      ['Assignee is not a member of the tenant', 'Reject that value; never accept it unchecked'],
      ['Provider returned 503', 'Leave it to the retry-with-backoff layer'],
    ],
    hints: ['Transport failures and format failures are handled by different layers.'],
    explanation: 'Format problems get a repair, persistent failures get the product\'s fallback, authority problems are rejected outright, and transport errors belong to the retry layer from module 1. Keeping these apart is what keeps the loops bounded.',
  }),
  quiz({
    slug: 'quiz-coerce-or-reject',
    difficulty: 2,
    reviewOf: ref(M, 'repair-or-reject', 'check-action-items'),
    prompt: 'An action-item reply has `"due": "2026-02-30"`. Which handling is correct?',
    options: [
      'Roll it over to 2026-03-02, as `Date` does',
      'Clamp it to 2026-02-28, the last real day',
      'Treat it as invalid and ask for a repair',
      'Store the string as given for a human',
    ],
    answer: 2,
    hints: ['Who decided that the deadline is March 2nd?'],
    explanation: 'February 30th does not exist, so the reply is invalid and goes through repair. `new Date(2026, 1, 30)` silently rolls over to March 2nd and clamping invents February 28th: both store a deadline nobody chose. Storing the raw string moves the bug to every reader of that column.',
    skills: ['crud-validation', 'date-math'],
  }),
  fnEx({
    slug: 'check-action-items',
    title: 'Challenge: validate extracted action items',
    difficulty: 3,
    prompt: 'Export `checkActionItems(value, memberIds)`. The model was asked for `{ "items": [{ "title", "due", "assignee" }] }`. Return a list of error strings (empty when valid):\n\n- If `value` is not a plain object or `value.items` is not an array: return `["items must be an array"]`.\n- If there are more than 20 items: return `["too many items"]`.\n- Otherwise, for each item `i` (with `p = "items[" + i + "]"`), in this order:\n  1. `title` must be a string whose trimmed length is 1 to 120, else `p + ".title must be 1 to 120 characters"`;\n  2. `due` must be `null` or a real calendar date written exactly `YYYY-MM-DD`, else `p + ".due must be null or a real YYYY-MM-DD date"`;\n  3. `assignee` must be `null` or one of `memberIds`, else `p + ".assignee is not a member"`;\n  4. any other key: `p + " has unknown key " + key`.\n- An item that is not a plain object gives `p + " must be an object"` and nothing else for that item.',
    fn: 'checkActionItems',
    starter: S('checkActionItems(value, memberIds)'),
    solution: `const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function isRealDate(s) {
  if (typeof s !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function checkActionItems(value, memberIds) {
  if (!isObject(value) || !Array.isArray(value.items)) return ['items must be an array'];
  if (value.items.length > 20) return ['too many items'];
  const errors = [];
  value.items.forEach((item, i) => {
    const p = 'items[' + i + ']';
    if (!isObject(item)) { errors.push(p + ' must be an object'); return; }
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (title.length < 1 || title.length > 120) errors.push(p + '.title must be 1 to 120 characters');
    if (item.due !== null && !isRealDate(item.due)) errors.push(p + '.due must be null or a real YYYY-MM-DD date');
    if (item.assignee !== null && !memberIds.includes(item.assignee)) errors.push(p + '.assignee is not a member');
    for (const key of Object.keys(item)) if (!['title', 'due', 'assignee'].includes(key)) errors.push(p + ' has unknown key ' + key);
  });
  return errors;
}`,
    cases: [
      { args: [{ items: [{ title: 'Send invoice', due: '2026-11-20', assignee: 'u1' }, { title: 'Book room', due: null, assignee: null }] }, ['u1', 'u2']], expect: [] },
      { args: [{ items: [{ title: '  ', due: 'next Friday', assignee: 'u9' }] }, ['u1']], expect: ['items[0].title must be 1 to 120 characters', 'items[0].due must be null or a real YYYY-MM-DD date', 'items[0].assignee is not a member'] },
      { args: [{ items: [{ title: 'a', due: '2026-02-30', assignee: null }] }, []], expect: ['items[0].due must be null or a real YYYY-MM-DD date'], label: 'February 30th does not exist' },
      { args: [{ items: [{ title: 'a', due: '2028-02-29', assignee: null }] }, []], expect: [], label: 'a leap day is real' },
      { args: [{ items: [{ title: 'a', due: '2026-2-3', assignee: null }, { title: 'b', due: '2026-13-01', assignee: null }] }, []], expect: ['items[0].due must be null or a real YYYY-MM-DD date', 'items[1].due must be null or a real YYYY-MM-DD date'], label: 'wrong digits, month 13' },
      { args: [{ items: [{ title: 'a', due: null }] }, ['u1']], expect: ['items[0].assignee is not a member'], label: 'a missing assignee is not null' },
      { args: [{ items: [{ title: 'a'.repeat(120), due: null, assignee: null, priority: 'high' }] }, []], expect: ['items[0] has unknown key priority'], label: 'boundary title length, unknown key' },
      { args: [{ items: Array.from({ length: 21 }, () => ({ title: 'x', due: null, assignee: null })) }, []], expect: ['too many items'], label: 'more than 20 items' },
      { args: [{ items: Array.from({ length: 20 }, () => ({ title: 'x', due: null, assignee: null })) }, []], expect: [], label: 'boundary: exactly 20 items' },
      { args: [{ items: 'Send invoice' }, []], expect: ['items must be an array'], label: 'edge: items is a string' },
      { args: [{ items: [null, { title: 'ok', due: null, assignee: 'u1' }] }, ['u1']], expect: ['items[0] must be an object'], label: 'edge: a null item' },
    ],
    hints: ['Write `isRealDate(s)` first: a regex for the exact shape, then build a UTC date and check that year, month and day come back unchanged.', 'Return early for the two whole-reply errors; then loop over the items and collect per-item errors in the stated order.', '`null` is allowed for `due` and `assignee`, but a missing key gives `undefined`, which is not `null`.'],
    explanation: 'The rules mix three kinds of check: shape (object, array, length), real-world validity (calendar dates, which `Date` silently rolls over), and authority (an assignee must be a real member, not whatever name the model produced). The round-trip date check catches February 30th; the membership check is the one that keeps model output from assigning work to strangers.',
    skills: ['crud-validation', 'date-math'],
  }),
]);

export default module_(M, 'Structured Output You Can Trust', [jsonSchemas, repair]);
