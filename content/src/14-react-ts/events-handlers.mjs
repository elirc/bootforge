import { lesson, quiz, outputEx, variants, code } from '../_lib.mjs';
import { tsFnEx, tsCodeEx, TS_CONVENTION } from './_shared.mjs';

export default lesson(
  'events-and-handlers',
  'Typed Events & Handler Props',
  `
${TS_CONVENTION}

## Handlers are typed contracts

A callback prop's type says exactly what the child will report:

\`\`\`ts
interface SearchBoxProps {
  value: string;
  onChange: (value: string) => void;   // the child reports the NEW TEXT, not an event
  onSubmit: (value: string) => void;
}
\`\`\`

Passing the extracted **value** instead of the raw event is a deliberate API choice: parents get what they care about, and only the leaf component knows event plumbing. In this course a simulated change event is:

\`\`\`ts
interface ChangeEvent { target: { value: string } }
interface CheckEvent  { target: { checked: boolean } }
interface KeyEvent    { key: string }
\`\`\`

### Worked example: the extraction boundary

\`\`\`ts
function SearchBox({ value, onChange }: SearchBoxProps): Element {
  return {
    type: 'input',
    props: {
      value,
      onInput: (e: ChangeEvent) => onChange(e.target.value),  // unwrap HERE
    },
    children: [],
  };
}
\`\`\`

The arrow adapts between two signatures: the DOM-ish \`(e: ChangeEvent) => void\` that inputs emit, and the clean \`(value: string) => void\` the parent wants. That adapter line is the whole job of a controlled input.

Handlers also **compose**: "call the prop handler, then also track analytics" is a function that calls two functions. You will write the composer.

### Common mistakes

- \`onChange: Function\` — accepts anything, guarantees nothing. Always write the full signature.
- Forwarding the raw event upward — every parent now depends on the event shape.
- Calling the handler instead of passing it: \`onClick: handleClick()\` fires during render.
`,
  [
    quiz({
      slug: 'quiz-value-not-event',
      prompt: 'Why type a reusable input’s prop `onChange: (value: string) => void` rather than `(e: ChangeEvent) => void`?',
      options: [
        'Events cannot cross component boundaries once React has finished handling them',
        'Parents get just the data; only the leaf knows how to unwrap the event',
        'It avoids a memory leak',
        'TypeScript cannot type event objects',
      ],
      answer: 1,
      explanation:
        'The extraction boundary keeps event plumbing in one place. A parent handling `(value: string)` works unchanged whether the source is an input, a textarea, a select, or a test calling the prop directly. Leaking the event upward couples every consumer to DOM details.',
    }),
    quiz({
      slug: 'quiz-call-vs-pass',
      prompt: 'Spot the bug: `{ type: "button", props: { onClick: save() }, children: ["Save"] }`',
      options: [
        'Nothing wrong',
        '`save()` runs during render, and onClick gets its return value',
        'onClick must be named onPress',
        'Buttons cannot have onClick in our convention; only forms may receive click handlers',
      ],
      answer: 1,
      explanation:
        'Props want a FUNCTION to call later; `save()` invokes it now. The classic symptom: the action fires once per render and never on click. Write `onClick: save` or `onClick: () => save(id)` when arguments are needed.',
    }),
    outputEx({
      slug: 'output-handler-adapter',
      title: 'Predict the output: the adapter arrow',
      language: 'ts',
      code: code`
        interface ChangeEvent { target: { value: string } }
        const received: string[] = [];
        const onChange = (value: string) => { received.push(value); };
        // the adapter a controlled input wires up:
        const onInput = (e: ChangeEvent) => onChange(e.target.value.trim());
        onInput({ target: { value: '  ada ' } });
        onInput({ target: { value: 'grace' } });
        console.log(received.join(','));
      `,
      difficulty: 1,
      hints: ['The adapter trims before forwarding.'],
      explanation:
        "ada,grace — the adapter unwraps `e.target.value`, normalizes it (trim), and forwards a clean string. Normalization living in the adapter means the parent NEVER sees the raw '  ada ' — one place to enforce input hygiene.",
    }),
    ...variants(
      [
        {
          slug: 'extract-value',
          fn: 'extractValue',
          sig: '(e: { target: { value: string } }) => string',
          desc: 'takes a simulated change event `{ target: { value: string } }` and returns the value.',
          cases: [
            { args: [{ target: { value: 'hello' } }], expect: 'hello' },
            { args: [{ target: { value: '' } }], expect: '' },
          ],
          sol: 'export function extractValue(e: { target: { value: string } }): string {\n  return e.target.value;\n}',
          hint: 'Reach through target to value.',
          why: 'The smallest possible adapter — but naming it documents the event shape once, and every controlled input in the codebase can share it instead of re-spelling e.target.value.',
          d: 1,
        },
        {
          slug: 'extract-checked',
          fn: 'extractChecked',
          sig: '(e: { target: { checked: boolean } }) => boolean',
          desc: 'takes a simulated checkbox event `{ target: { checked: boolean } }` and returns the checked boolean.',
          cases: [
            { args: [{ target: { checked: true } }], expect: true },
            { args: [{ target: { checked: false } }], expect: false },
          ],
          sol: 'export function extractChecked(e: { target: { checked: boolean } }): boolean {\n  return e.target.checked;\n}',
          hint: 'Same shape, different field: target.checked.',
          why: 'Checkboxes report `checked`, not `value` — a separate typed extractor stops the painful bug of reading `.value` from a checkbox (which is the string "on", not a boolean).',
          d: 1,
        },
        {
          slug: 'parse-numeric-input',
          fn: 'extractNumber',
          sig: '(e: { target: { value: string } }, fallback: number) => number',
          desc: 'extracts `target.value` and parses it with `Number(...)`; returns the fallback when the parse yields NaN or the string is empty. `extractNumber({target:{value:"42"}}, 0)` → `42`; `extractNumber({target:{value:"abc"}}, 0)` → `0`; `extractNumber({target:{value:""}}, 5)` → `5`.',
          cases: [
            { args: [{ target: { value: '42' } }, 0], expect: 42 },
            { args: [{ target: { value: 'abc' } }, 0], expect: 0 },
            { args: [{ target: { value: '' } }, 5], expect: 5 },
            { args: [{ target: { value: '3.5' } }, 0], expect: 3.5 },
          ],
          sol: code`
            export function extractNumber(e: { target: { value: string } }, fallback: number): number {
              const raw = e.target.value;
              if (raw === '') return fallback;
              const n = Number(raw);
              return Number.isNaN(n) ? fallback : n;
            }
          `,
          hint: "Empty string first (Number('') is 0, which would mask it!), then Number + isNaN check.",
          hint2: "const raw = e.target.value; if (raw.trim() === '') return fallback; const n = Number(raw); return Number.isNaN(n) ? fallback : n;",
          why: "DOM inputs ALWAYS hand you strings — even `<input type=\"number\">`. The subtle trap the empty-string guard avoids: `Number('')` is 0, not NaN, so without the guard clearing the field would silently mean zero.",
          d: 2,
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Event extractor: ${p.fn}`,
          prompt: `Export \`${p.fn}\` with signature \`${p.sig}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* typed params */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    tsCodeEx({
      slug: 'compose-handlers',
      title: 'Compose handlers',
      prompt: code`
        Export \`composeHandlers<T>(...handlers: Array<((arg: T) => void) | undefined>)\` returning ONE handler
        \`(arg: T) => void\` that calls each provided handler in order with the same argument, SKIPPING any that are undefined.
        Use case: \`onClick: composeHandlers(props.onClick, trackClick)\` — the component adds behavior without clobbering the caller's handler.
      `,
      difficulty: 2,
      starter: code`
        export function composeHandlers<T>(
          ...handlers: Array<((arg: T) => void) | undefined>
        ): (arg: T) => void {
          // your code here
        }
      `,
      solution: code`
        export function composeHandlers<T>(
          ...handlers: Array<((arg: T) => void) | undefined>
        ): (arg: T) => void {
          return (arg: T) => {
            for (const h of handlers) {
              if (h) h(arg);
            }
          };
        }
      `,
      tests: [
        {
          name: 'calls every handler in order with the same argument',
          code: `
            assert.equal(typeof mod.composeHandlers, 'function', 'export composeHandlers');
            const log = [];
            const combined = mod.composeHandlers((v) => log.push('a:' + v), (v) => log.push('b:' + v));
            assert.equal(typeof combined, 'function', 'must return a handler function');
            combined('x');
            assert.deepStrictEqual(log, ['a:x', 'b:x']);
          `,
        },
        {
          name: 'skips undefined handlers',
          code: `
            const log = [];
            const combined = mod.composeHandlers(undefined, (v) => log.push(v), undefined);
            combined(7);
            assert.deepStrictEqual(log, [7]);
          `,
        },
        {
          name: 'zero handlers → a safe no-op',
          code: `
            const combined = mod.composeHandlers();
            combined('anything');
          `,
        },
      ],
      hints: [
        'Return an arrow that loops over handlers, guarding each with if (h).',
        'The undefined entries model optional callback props that were not passed.',
      ],
      explanation:
        'Wrapper components constantly need "do my thing AND the caller’s thing" on the same event. Accepting `undefined` members makes the composer play nicely with optional props — `composeHandlers(props.onClick, internal)` needs no call-site guard. Order is preserved: caller’s handler first is the convention.',
    }),
    tsCodeEx({
      slug: 'on-enter',
      title: 'Key filter: only Enter',
      prompt: code`
        Export \`onEnter(fn: (value: string) => void)\` returning a keyboard handler
        \`(e: { key: string; target: { value: string } }) => void\` that calls \`fn(e.target.value)\` ONLY when \`e.key === 'Enter'\`, and does nothing otherwise.
      `,
      difficulty: 2,
      starter: code`
        interface KeyEvent { key: string; target: { value: string } }

        export function onEnter(fn: (value: string) => void): (e: KeyEvent) => void {
          // your code here
        }
      `,
      solution: code`
        interface KeyEvent { key: string; target: { value: string } }

        export function onEnter(fn: (value: string) => void): (e: KeyEvent) => void {
          return (e: KeyEvent) => {
            if (e.key === 'Enter') fn(e.target.value);
          };
        }
      `,
      tests: [
        {
          name: 'Enter triggers with the current value',
          code: `
            assert.equal(typeof mod.onEnter, 'function', 'export onEnter');
            const got = [];
            const handler = mod.onEnter((v) => got.push(v));
            handler({ key: 'Enter', target: { value: 'search me' } });
            assert.deepStrictEqual(got, ['search me']);
          `,
        },
        {
          name: 'other keys are ignored',
          code: `
            const got = [];
            const handler = mod.onEnter((v) => got.push(v));
            handler({ key: 'a', target: { value: 'nope' } });
            handler({ key: 'Escape', target: { value: 'nope' } });
            assert.deepStrictEqual(got, []);
          `,
        },
        { name: 'each Enter press sends the value at that moment', code: "const got = []; const h = mod.onEnter((v) => got.push(v)); h({ key: 'Enter', target: { value: 'a' } }); h({ key: 'enter', target: { value: 'b' } }); h({ key: 'Enter', target: { value: '' } }); assert.deepStrictEqual(got, ['a', '']);" },
      ],
      hints: ['A handler factory: close over fn, return the filtering handler.', "return (e) => { if (e.key === 'Enter') fn(e.target.value); };"],
      explanation:
        '"Submit on Enter" as a reusable combinator: the filter (which key) and the extraction (target.value) live in the factory; the parent passes a clean `(value) => void`. Compare writing the if-statement inline in every input — same logic, n copies.',
    }),
    tsCodeEx({
      slug: 'field-handler-factory',
      title: 'One handler for every form field',
      prompt: code`
        Export \`makeFieldHandler<T>(onField: (field: keyof T & string, value: string) => void)\` returning
        \`(field: keyof T & string) => (e: { target: { value: string } }) => void\` — a curried factory:
        call it with a field name to get a change handler for that field; the handler extracts the value and calls \`onField(field, value)\`.
      `,
      difficulty: 2,
      starter: code`
        interface ChangeEvent { target: { value: string } }

        export function makeFieldHandler<T>(
          onField: (field: keyof T & string, value: string) => void
        ) {
          // return (field) => (e) => ...
        }
      `,
      solution: code`
        interface ChangeEvent { target: { value: string } }

        export function makeFieldHandler<T>(
          onField: (field: keyof T & string, value: string) => void
        ) {
          return (field: keyof T & string) => (e: ChangeEvent) => {
            onField(field, e.target.value);
          };
        }
      `,
      tests: [
        {
          name: 'curried: field → event → onField(field, value)',
          code: `
            assert.equal(typeof mod.makeFieldHandler, 'function', 'export makeFieldHandler');
            const calls = [];
            const forField = mod.makeFieldHandler((f, v) => calls.push([f, v]));
            assert.equal(typeof forField, 'function', 'first call returns a field-taking function');
            const onEmail = forField('email');
            assert.equal(typeof onEmail, 'function', 'second call returns an event handler');
            onEmail({ target: { value: 'a@b.c' } });
            forField('name')({ target: { value: 'Ada' } });
            assert.deepStrictEqual(calls, [['email', 'a@b.c'], ['name', 'Ada']]);
          `,
        },
        {
          name: 'handlers for different fields are independent',
          code: `
            const calls = [];
            const forField = mod.makeFieldHandler((f, v) => calls.push(f + '=' + v));
            const h1 = forField('a');
            const h2 = forField('b');
            h2({ target: { value: '2' } });
            h1({ target: { value: '1' } });
            assert.deepStrictEqual(calls, ['b=2', 'a=1']);
          `,
        },
        { name: 'the handler reads the value at call time and passes the field name through', code: "const calls = []; const forField = mod.makeFieldHandler((f, v) => calls.push([f, v])); const onEmail = forField('email'); const ev = { target: { value: 'a' } }; onEmail(ev); ev.target.value = 'ab'; onEmail(ev); assert.deepStrictEqual(calls, [['email', 'a'], ['email', 'ab']]);" },
      ],
      hints: [
        'Two nested arrows: (field) => (e) => onField(field, e.target.value).',
        'keyof T is erased at runtime — the generic documents that field names come from the form shape.',
      ],
      explanation:
        'The curried factory collapses a dozen per-field handlers into one: `onInput: forField("email")`. `keyof T & string` is the TypeScript payoff — misspell a field name at a call site and the compiler rejects it, because the key must come from the form’s own type.',
    }),
    ...variants(
      [
        {
          slug: 'extract-radio',
          fn: 'selectedRadio',
          sig: '(radios: Array<{ value: string; checked: boolean }>) => string | null',
          desc: 'returns the value of the checked radio, or null when none is checked (first checked wins if several claim it).',
          cases: [
            { args: [[{ value: 'sm', checked: false }, { value: 'md', checked: true }]], expect: 'md' },
            { args: [[{ value: 'sm', checked: false }]], expect: null },
            { args: [[]], expect: null },
          ],
          sol: code`
            export function selectedRadio(radios: Array<{ value: string; checked: boolean }>): string | null {
              const hit = radios.find((r) => r.checked);
              return hit ? hit.value : null;
            }
          `,
          hint: 'find the checked one; map absence to null.',
          why: 'Radio groups spread one answer across n inputs; the extractor reduces them to the single `string | null` the state wants. Returning null for "nothing picked yet" keeps the unanswered state representable.',
          d: 1,
        },
        {
          slug: 'extract-range',
          fn: 'extractPercent',
          sig: '(e: { target: { value: string; min: string; max: string } }) => number',
          desc: "converts a range-slider event to a 0-100 percentage: parse value/min/max as numbers, return Math.round(((value - min) / (max - min)) * 100). Assume max > min.",
          cases: [
            { args: [{ target: { value: '50', min: '0', max: '100' } }], expect: 50 },
            { args: [{ target: { value: '15', min: '10', max: '20' } }], expect: 50 },
            { args: [{ target: { value: '10', min: '10', max: '20' } }], expect: 0 },
            { args: [{ target: { value: '20', min: '10', max: '20' } }], expect: 100 },
          ],
          sol: code`
            export function extractPercent(e: { target: { value: string; min: string; max: string } }): number {
              const value = Number(e.target.value);
              const min = Number(e.target.min);
              const max = Number(e.target.max);
              return Math.round(((value - min) / (max - min)) * 100);
            }
          `,
          hint: 'All three attributes are STRINGS; normalize to the position within [min, max].',
          hint2: "const v = Number(e.target.value), lo = Number(e.target.min), hi = Number(e.target.max); return Math.round(((v - lo) / (hi - lo)) * 100);",
          why: 'Sliders report raw values in their own scale; most consumers want a normalized percentage. The three Number() calls are the recurring truth about the DOM: every attribute is a string until you say otherwise.',
          d: 2,
        },
        {
          slug: 'handler-with-payload',
          fn: 'bindArg',
          sig: 'bindArg<A, B>(fn: (a: A, b: B) => void, a: A): (b: B) => void',
          desc: 'partially applies the first argument: `bindArg(remove, item.id)` returns the one-arg handler lists need. (This is drill as fnEx-able? no — tests call functions.)',
          custom: true,
          d: 2,
        },
      ],
      (p) =>
        p.custom
          ? tsCodeEx({
              slug: p.slug,
              title: 'Partial application for row handlers',
              prompt:
                'Export `bindArg<A, B>(fn: (a: A, b: B) => void, a: A): (b: B) => void` — returns a handler with the first argument pre-bound. Usage per row: `onClick: bindArg(onRemove, row.id)`.',
              difficulty: 2,
              starter: 'export function bindArg<A, B>(fn: (a: A, b: B) => void, a: A): (b: B) => void {\n  // your code here\n}\n',
              solution: 'export function bindArg<A, B>(fn: (a: A, b: B) => void, a: A): (b: B) => void {\n  return (b: B) => fn(a, b);\n}',
              tests: [
                {
                  name: 'pre-binds the first argument',
                  code: "assert.equal(typeof mod.bindArg, 'function', 'export bindArg'); const got = []; const h = mod.bindArg((id, e) => got.push([id, e]), 7); h('evt'); assert.deepStrictEqual(got, [[7, 'evt']]);",
                },
                {
                  name: 'separate bindings stay separate',
                  code: "const got = []; const f = (id) => got.push(id); const h1 = mod.bindArg((id, _e) => f(id), 1); const h2 = mod.bindArg((id, _e) => f(id), 2); h2(null); h1(null); assert.deepStrictEqual(got, [2, 1]);",
                },
                {
                  name: 'the bound argument comes first, the event second',
                  code: "const calls = []; const h = mod.bindArg((a, b) => { calls.push([a, b]); }, 'row-3'); h('click'); h('dblclick'); assert.deepStrictEqual(calls, [['row-3', 'click'], ['row-3', 'dblclick']]);",
                },
              ],
              hints: ['The returned handler takes only the second argument; the first is captured when bindArg is called.', 'Return (b) => fn(a, b).'],
              explanation:
                'Per-row handlers are partial application: the generic row component wants `(event) => void`, your domain function wants `(id, event)`. bindArg bridges them without an inline arrow at every call site — and `<A, B>` keeps both halves typed.',
            })
          : tsFnEx({
              slug: p.slug,
              title: `Event extractor: ${p.fn}`,
              prompt: `Export \`${p.fn}\` with signature \`${p.sig}\` that ${p.desc}`,
              fn: p.fn,
              cases: p.cases,
              difficulty: p.d,
              starter: `export function ${p.fn}(/* typed params */) {\n  // your code here\n}\n`,
              solution: p.sol,
              hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
              explanation: p.why,
            })
    ),
    quiz({
      slug: 'quiz-change-vs-input',
      prompt: 'For a controlled text input, why does React-style code listen to the continuous input/change-per-keystroke event rather than the browser’s blur-time change event?',
      options: [
        'The blur-time event does not exist on inputs, only on forms and other containers',
        'A controlled input must get its new value on every keystroke, or it freezes',
        'Keystroke events are faster to dispatch',
        'blur events cannot carry a value',
      ],
      answer: 1,
      explanation:
        'A controlled input displays exactly `value`; if state only updates on blur, every keystroke renders the OLD value and typing appears dead. The per-keystroke event keeps the value → state → value loop closed in real time. (React’s onChange is deliberately the continuous event, unlike the native one.)',
    }),
    quiz({
      slug: 'quiz-handler-type-mean',
      prompt: 'A props type declares `onSubmit: (data: { email: string }) => Promise<void>`. What does this tell the component author?',
      options: [
        'Nothing enforceable',
        'The handler is async, so the component may await it to show a spinner',
        'onSubmit must be called exactly once',
        'The component must validate the email format before it is allowed to call onSubmit',
      ],
      answer: 1,
      explanation:
        'A `Promise<void>` return type is a contract about TIMING: the handler has an async lifecycle the child may await (disable the button, show progress, re-enable on settle). Typing it `=> void` instead would say "fire and forget". Signatures communicate behavior, not just data shapes.',
    }),
    ...variants(
      [
        {
          slug: 'extract-select-multi',
          fn: 'extractSelected',
          sig: '(e: { target: { options: Array<{ value: string; selected: boolean }> } }) => string[]',
          desc: 'models a multi-select: returns the values of the selected options, in order.',
          cases: [
            {
              args: [{ target: { options: [{ value: 'a', selected: true }, { value: 'b', selected: false }, { value: 'c', selected: true }] } }],
              expect: ['a', 'c'],
            },
            { args: [{ target: { options: [] } }], expect: [] },
            { args: [{ target: { options: [{ value: 'x', selected: false }, { value: 'y', selected: false }] } }], expect: [], label: "nothing selected" },
          ],
          sol: code`
            export function extractSelected(
              e: { target: { options: Array<{ value: string; selected: boolean }> } }
            ): string[] {
              return e.target.options.filter((o) => o.selected).map((o) => o.value);
            }
          `,
          hint: 'filter on selected, map to value.',
          hint2: "e.target.options.filter((o) => o.selected).map((o) => o.value)",
          why: 'Multi-selects hide their answer across an options collection — the extractor condenses it to the string[] parents actually want. (The real DOM makes this worse with a live HTMLCollection; the shape here is the cleaned-up idea.)',
          d: 2,
        },
        {
          slug: 'trimmed-change',
          fn: 'normalizedValue',
          sig: '(e: { target: { value: string } }) => string',
          desc: 'extracts the value, trims it, and collapses internal whitespace runs to single spaces. `{"  a   b "}` → `"a b"`.',
          cases: [
            { args: [{ target: { value: '  a   b ' } }], expect: 'a b' },
            { args: [{ target: { value: 'clean' } }], expect: 'clean' },
            { args: [{ target: { value: '   ' } }], expect: '' },
          ],
          sol: code`
            export function normalizedValue(e: { target: { value: string } }): string {
              return e.target.value.trim().replace(/\\s+/g, ' ');
            }
          `,
          nudge: "Read e.target.value, then clean it: no spaces at the ends and single spaces inside.",
          hint: "trim, then replace(/\\s+/g, ' ').",
          why: 'Search queries and tags want normalized whitespace; doing it in the extractor means state NEVER holds the messy version — compare lesson 13’s "derive, don’t store": here it is "normalize at the boundary, don’t scrub later".',
          d: 2,
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Event extractor: ${p.fn}`,
          prompt: `Export \`${p.fn}\` with signature \`${p.sig}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* typed params */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'key-combo-label',
          fn: 'comboLabel',
          sig: '(e: { key: string; ctrlKey: boolean; shiftKey: boolean }) => string',
          desc: "builds a shortcut label from a keyboard event: optional 'Ctrl+' then optional 'Shift+' then the key UPPERCASED. `{key:'s',ctrlKey:true,shiftKey:false}` → `'Ctrl+S'`.",
          cases: [
            { args: [{ key: 's', ctrlKey: true, shiftKey: false }], expect: 'Ctrl+S' },
            { args: [{ key: 'p', ctrlKey: true, shiftKey: true }], expect: 'Ctrl+Shift+P' },
            { args: [{ key: 'a', ctrlKey: false, shiftKey: false }], expect: 'A' },
          ],
          sol: code`
            export function comboLabel(e: { key: string; ctrlKey: boolean; shiftKey: boolean }): string {
              return (e.ctrlKey ? 'Ctrl+' : '') + (e.shiftKey ? 'Shift+' : '') + e.key.toUpperCase();
            }
          `,
          hint: 'Concatenate three pieces, two of them conditional.',
          why: 'Keyboard events carry modifier booleans ALONGSIDE the key — a shortcut system reads all of them. Building the canonical label string lets a keymap be a plain Record<string, handler> keyed by these labels.',
          d: 1,
        },
        {
          slug: 'form-values-from-fields',
          fn: 'collectValues',
          sig: '(fields: Array<{ name: string; value: string }>) => Record<string, string>',
          desc: "models reading a whole form at submit: converts the field array to a record of name → value (later duplicates overwrite).",
          cases: [
            { args: [[{ name: 'email', value: 'a@b.c' }, { name: 'pw', value: 'x' }]], expect: { email: 'a@b.c', pw: 'x' } },
            { args: [[]], expect: {} },
            { args: [[{ name: 'q', value: '1' }, { name: 'q', value: '2' }]], expect: { q: '2' } },
          ],
          sol: code`
            export function collectValues(fields: Array<{ name: string; value: string }>): Record<string, string> {
              const out: Record<string, string> = {};
              for (const f of fields) {
                out[f.name] = f.value;
              }
              return out;
            }
          `,
          hint: 'Loop and assign by name.',
          why: 'This is FormData-to-object, simulated: submit handlers want a record, the DOM offers a field collection. In uncontrolled forms this conversion IS the read path, and the name attribute doubles as the record key.',
          d: 1,
        },
      ],
      (p) =>
        tsFnEx({
          slug: p.slug,
          title: `Event utility: ${p.fn}`,
          prompt: `Export \`${p.fn}\` with signature \`${p.sig}\` that ${p.desc}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.d,
          starter: `export function ${p.fn}(/* typed params */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    tsCodeEx({
      slug: 'checkbox-adapter',
      title: 'Checkbox handler factory',
      prompt: code`
        Export \`checkboxHandler(onToggle: (checked: boolean) => void)\` returning a handler
        \`(e: { target: { checked: boolean } }) => void\` that extracts the checked flag and forwards it.
        Also export \`invertedCheckboxHandler(onToggle)\` — same, but forwards the NEGATED flag (for "hide completed"-style
        checkboxes that store the opposite of what they display).
      `,
      difficulty: 2,
      starter: code`
        type CheckEvent = { target: { checked: boolean } };

        export function checkboxHandler(onToggle: (checked: boolean) => void): (e: CheckEvent) => void {
          // your code here
        }

        export function invertedCheckboxHandler(onToggle: (checked: boolean) => void): (e: CheckEvent) => void {
          // your code here
        }
      `,
      solution: code`
        type CheckEvent = { target: { checked: boolean } };

        export function checkboxHandler(onToggle: (checked: boolean) => void): (e: CheckEvent) => void {
          return (e: CheckEvent) => onToggle(e.target.checked);
        }

        export function invertedCheckboxHandler(onToggle: (checked: boolean) => void): (e: CheckEvent) => void {
          return (e: CheckEvent) => onToggle(!e.target.checked);
        }
      `,
      tests: [
        {
          name: 'forwards the checked flag',
          code: `
            assert.equal(typeof mod.checkboxHandler, 'function', 'export checkboxHandler');
            const got = [];
            const h = mod.checkboxHandler((c) => got.push(c));
            h({ target: { checked: true } });
            h({ target: { checked: false } });
            assert.deepStrictEqual(got, [true, false]);
          `,
        },
        {
          name: 'inverted variant negates',
          code: `
            assert.equal(typeof mod.invertedCheckboxHandler, 'function', 'export invertedCheckboxHandler');
            const got = [];
            const h = mod.invertedCheckboxHandler((c) => got.push(c));
            h({ target: { checked: true } });
            assert.deepStrictEqual(got, [false]);
          `,
        },
        { name: 'unchecked boxes are reported too', code: "const a = []; mod.checkboxHandler((c) => a.push(c))({ target: { checked: false } }); mod.invertedCheckboxHandler((c) => a.push(c))({ target: { checked: false } }); assert.deepStrictEqual(a, [false, true]);" },
      ],
      hints: ["A checkbox reports target.checked, not target.value; each adapter forwards that boolean (or its negation).", 'Both are one-line arrows; the inverted one adds a !.'],
      explanation:
        'The inverted variant encodes a real mismatch: the checkbox says "Hide completed" but state stores `showCompleted`. Doing the negation in the ADAPTER keeps both the component and the state honest — neither needs to know the other is flipped.',
    }),
    quiz({
      slug: 'quiz-prevent-default',
      prompt: 'A form’s submit handler starts with `e.preventDefault()`. What is it preventing, and where does that call belong?',
      options: [
        'It stops React re-rendering the form; it belongs in the reducer, before state changes',
        'It stops the native form submission; call it early in the handler',
        'It cancels the fetch; it belongs in cleanup',
        'It blocks other handlers; it belongs in useEffect',
      ],
      answer: 1,
      explanation:
        'Native form submit navigates the page — the SPA killer. preventDefault is an imperative instruction to the event object, so it can only live where the event exists: the handler. Calling it first means even an early-return validation path cannot accidentally let the navigation through.',
    }),
    tsCodeEx({
      slug: 'once-handler',
      title: 'Fire-once handler',
      prompt: code`
        Export \`once<T>(fn: (arg: T) => void): (arg: T) => void\` — the returned handler calls \`fn\` on the FIRST
        invocation only; later invocations do nothing. (Think "submit" buttons that must not double-fire.)
      `,
      difficulty: 2,
      starter: code`
        export function once<T>(fn: (arg: T) => void): (arg: T) => void {
          // your code here
        }
      `,
      solution: code`
        export function once<T>(fn: (arg: T) => void): (arg: T) => void {
          let fired = false;
          return (arg: T) => {
            if (fired) return;
            fired = true;
            fn(arg);
          };
        }
      `,
      tests: [
        {
          name: 'only the first call lands',
          code: `
            assert.equal(typeof mod.once, 'function', 'export once');
            const got = [];
            const h = mod.once((v) => got.push(v));
            h('a'); h('b'); h('c');
            assert.deepStrictEqual(got, ['a']);
          `,
        },
        {
          name: 'independent wrappers have independent flags',
          code: `
            let n = 0;
            const inc = () => n++;
            const h1 = mod.once(inc);
            const h2 = mod.once(inc);
            h1(undefined); h1(undefined); h2(undefined);
            assert.equal(n, 2);
          `,
        },
        {
          name: 'sets the flag BEFORE calling fn (reentrancy-safe)',
          code: `
            const got = [];
            const h = mod.once((v) => { got.push(v); if (v === 'first') h('again'); });
            h('first');
            assert.deepStrictEqual(got, ['first'], 'a reentrant call from inside fn must be blocked');
          `,
        },
      ],
      hints: [
        'A closure boolean; check-return, set, then call.',
        'Set the flag BEFORE invoking fn — the last test calls the handler from inside fn.',
      ],
      explanation:
        'The reentrancy test encodes the subtle ordering rule: flag first, call second. Set the flag after calling and a handler that (directly or via an event cascade) re-triggers itself slips through. The same flag-before-work ordering shows up in locks and in "isSubmitting" guards.',
    }),
    tsCodeEx({
      slug: 'guard-handler',
      title: 'Conditional handler',
      prompt: code`
        Export \`guard<T>(pred: (arg: T) => boolean, fn: (arg: T) => void): (arg: T) => void\` — the returned handler
        calls \`fn(arg)\` only when \`pred(arg)\` is true. (onEnter was a special case of this.)
      `,
      difficulty: 2,
      starter: code`
        export function guard<T>(pred: (arg: T) => boolean, fn: (arg: T) => void): (arg: T) => void {
          // your code here
        }
      `,
      solution: code`
        export function guard<T>(pred: (arg: T) => boolean, fn: (arg: T) => void): (arg: T) => void {
          return (arg: T) => {
            if (pred(arg)) fn(arg);
          };
        }
      `,
      tests: [
        {
          name: 'filters by the predicate',
          code: `
            assert.equal(typeof mod.guard, 'function', 'export guard');
            const got = [];
            const h = mod.guard((n) => n > 2, (n) => got.push(n));
            [1, 2, 3, 4].forEach(h);
            assert.deepStrictEqual(got, [3, 4]);
          `,
        },
        {
          name: 'rebuilds onEnter in one line',
          code: `
            const got = [];
            const h = mod.guard((e) => e.key === 'Enter', (e) => got.push(e.target.value));
            h({ key: 'a', target: { value: 'no' } });
            h({ key: 'Enter', target: { value: 'yes' } });
            assert.deepStrictEqual(got, ['yes']);
          `,
        },
        { name: 'the predicate sees the argument and fn is not called when it fails', code: "const seen = []; const ran = []; const h = mod.guard((n) => { seen.push(n); return n > 2; }, (n) => ran.push(n)); h(1); h(3); h(2); assert.deepStrictEqual(seen, [1, 3, 2]); assert.deepStrictEqual(ran, [3]);" },
      ],
      hints: ['One arrow, one if.', "return (arg) => { if (pred(arg)) fn(arg); };"],
      explanation:
        'Generalizing onEnter reveals the algebra: handlers are just functions, so filters (guard), sequencing (composeHandlers), and limits (once) are ordinary combinators. The second test literally reconstructs onEnter as `guard(isEnter, pick)` — small pieces composing.',
    }),
    quiz({
      slug: 'quiz-handler-identity',
      prompt: 'Why might `onClick: composeHandlers(props.onClick, track)` built INSIDE the component body interact badly with `React.memo` children?',
      options: [
        'composeHandlers is slow',
        'Each render makes a new function, so memoized children always re-render',
        'memo ignores function props, so the composed handler has no effect on rendering at all',
        'It breaks the event system',
      ],
      answer: 1,
      explanation:
        'Function identity strikes again: the composition is correct but freshly allocated per render, so reference-equality memoization always misses. The fix in real React is useCallback around the composed handler (or composing outside the component). Correctness and identity-stability are separate concerns — you now know to check both.',
    }),
    tsCodeEx({
      slug: 'search-box-challenge',
      title: 'Challenge: fully wired SearchBox',
      prompt: code`
        Export \`SearchBox(props)\` typed:
        \`\`\`ts
        interface SearchBoxProps {
          value: string;
          onChange: (value: string) => void;
          onSearch: (value: string) => void;
          disabled?: boolean;            // default false
        }
        \`\`\`
        Return \`{ type: 'div', props: { className: 'searchbox' }, children: [input, button] }\`:
        - input = \`{ type: 'input', props: { value, disabled, onInput, onKeyDown }, children: [] }\`
          onInput(e: {target:{value:string}}) calls \`onChange(e.target.value)\`;
          onKeyDown(e: {key:string; target:{value:string}}) calls \`onSearch(e.target.value)\` only for key 'Enter'.
        - button = \`{ type: 'button', props: { disabled, onClick }, children: ['Search'] }\`
          onClick() calls \`onSearch(value)\` — the CURRENT prop value — but must NOT call it when disabled is true.
      `,
      difficulty: 3,
      starter: code`
        interface SearchBoxProps {
          value: string;
          onChange: (value: string) => void;
          onSearch: (value: string) => void;
          disabled?: boolean;
        }

        export function SearchBox({ value, onChange, onSearch, disabled = false }: SearchBoxProps) {
          // your code here
        }
      `,
      solution: code`
        interface SearchBoxProps {
          value: string;
          onChange: (value: string) => void;
          onSearch: (value: string) => void;
          disabled?: boolean;
        }

        export function SearchBox({ value, onChange, onSearch, disabled = false }: SearchBoxProps) {
          return {
            type: 'div',
            props: { className: 'searchbox' },
            children: [
              {
                type: 'input',
                props: {
                  value,
                  disabled,
                  onInput: (e: { target: { value: string } }) => onChange(e.target.value),
                  onKeyDown: (e: { key: string; target: { value: string } }) => {
                    if (e.key === 'Enter') onSearch(e.target.value);
                  },
                },
                children: [],
              },
              {
                type: 'button',
                props: {
                  disabled,
                  onClick: () => {
                    if (!disabled) onSearch(value);
                  },
                },
                children: ['Search'],
              },
            ],
          };
        }
      `,
      tests: [
        {
          name: 'controlled input forwards changes',
          code: `
            assert.equal(typeof mod.SearchBox, 'function', 'export SearchBox');
            const changes = [];
            const el = mod.SearchBox({ value: 'q', onChange: (v) => changes.push(v), onSearch: () => {} });
            const input = el.children[0];
            assert.equal(input.props.value, 'q');
            input.props.onInput({ target: { value: 'qu' } });
            assert.deepStrictEqual(changes, ['qu']);
          `,
        },
        {
          name: 'Enter searches with the event value; other keys do not',
          code: `
            const searches = [];
            const el = mod.SearchBox({ value: 'x', onChange: () => {}, onSearch: (v) => searches.push(v) });
            el.children[0].props.onKeyDown({ key: 'a', target: { value: 'nope' } });
            el.children[0].props.onKeyDown({ key: 'Enter', target: { value: 'cats' } });
            assert.deepStrictEqual(searches, ['cats']);
          `,
        },
        {
          name: 'button searches with the prop value',
          code: `
            const searches = [];
            const el = mod.SearchBox({ value: 'dogs', onChange: () => {}, onSearch: (v) => searches.push(v) });
            el.children[1].props.onClick();
            assert.deepStrictEqual(searches, ['dogs']);
          `,
        },
        {
          name: 'disabled: both elements marked, click guarded',
          code: `
            const searches = [];
            const el = mod.SearchBox({ value: 'z', onChange: () => {}, onSearch: (v) => searches.push(v), disabled: true });
            assert.equal(el.children[0].props.disabled, true);
            assert.equal(el.children[1].props.disabled, true);
            el.children[1].props.onClick();
            assert.deepStrictEqual(searches, [], 'disabled click must not search');
          `,
        },
        {
          name: 'default disabled is false',
          code: `
            const el = mod.SearchBox({ value: '', onChange: () => {}, onSearch: () => {} });
            assert.equal(el.children[0].props.disabled, false);
          `,
        },
      ],
      hints: [
        'The input’s two handlers are the extractor and the Enter filter from earlier drills.',
        'The button closes over the PROP value — no event to unwrap.',
        'Guard the click with the disabled flag even though the button is "disabled" — defense in depth (and our fake DOM does not enforce disabled).',
      ],
      explanation:
        'A production-shaped controlled component: value down; three differently-sourced events up (input change via extractor, Enter via key filter, click via prop closure), each adapted to the same clean `(value: string) => void` contracts. The guarded click mirrors real React practice: the disabled attribute is UI, the guard is correctness.',
    }),
  ]
);
