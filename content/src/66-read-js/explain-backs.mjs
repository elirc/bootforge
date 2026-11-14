import { writtenEx } from '../_lib.mjs';

// Wave 15 core shape for Reading JavaScript (c19b): one explain-back per core lesson. Each states one of the lesson's
// key ideas (content/key-ideas/read-js.json) and puts its "why" in the rubric. Model answers are 200-350 characters.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills: ['code-reading', ...skills], starter: '', difficulty: 2, tier: 'core' });

export const EXPLAIN_BACKS = {
  'trace-state/accumulators': explain({
    slug: 'explain-accumulators', title: 'Explain: how to trace an accumulator loop',
    prompt: 'In 2–3 sentences, explain the three things you check when you read an accumulator loop, and why most report and total bugs are found there.',
    solution: 'I find each accumulator and check its starting value, how one iteration updates it, and what happens on the last item or an empty input. Totals, counts and grouped reports are all accumulators, so a wrong start, a skipped item or a missing final flush shows up directly as a wrong number.',
    rubric: [
      { id: 'three-checks', label: 'Names the initial value, the per-iteration update and the last item or empty input.' },
      { id: 'why-reports', label: 'Says report and total bugs are accumulator bugs, so these checks find them.' },
    ],
    hints: ['What can go wrong before the first iteration, during one, and after the last?'],
    explanation: 'Accumulator loops are the most common shape in business logic. A three-question checklist turns "read the loop" into something you can do in seconds.',
    skills: ['data-transformation'],
  }),
  'trace-state/references': explain({
    slug: 'explain-aliasing', title: 'Explain: aliasing and shallow copies',
    prompt: 'In 2–3 sentences, explain why a "copy" made with spread can still change the original, and what you look for in code that sorts or edits shared data.',
    solution: 'Two names can point at one object, and a spread copies only the top level, so nested objects stay shared and editing them edits the original. sort, reverse and splice also change the array in place. When reading, I look for writes to anything that came in as an argument, a cache or state.',
    rubric: [
      { id: 'shallow', label: 'Says spread copies one level, so nested objects are still shared.' },
      { id: 'in-place', label: 'Names in-place methods (sort, reverse, splice) or direct writes as the danger.' },
      { id: 'why-mystery', label: 'Explains the consequence: data changes somewhere else, far from the line that changed it.' },
    ],
    hints: ['After `const copy = { ...settings }`, is `copy.theme === settings.theme` for a nested object?'],
    explanation: 'Aliasing bugs show up far from their cause: the roster reorders itself, a cached user changes. Reading every write for "whose object is this?" is how you find them.',
    skills: ['immutability'],
  }),
  'closures-this/closures': explain({
    slug: 'explain-closure-capture', title: 'Explain: what a closure captures',
    prompt: 'In 2–3 sentences, explain what a closure captures, and how that leads to a stale value or a shared counter in real code.',
    solution: 'A closure captures variables, not their values at creation time, so it sees later changes to them, and every function created in the same scope shares them. A callback that keeps an old variable shows stale data, and functions sharing one variable share one counter or one cache.',
    rubric: [
      { id: 'variables', label: 'Says a closure captures variables (bindings), not a snapshot of values.' },
      { id: 'shared', label: 'Explains sharing: functions made in one scope see the same variables.' },
      { id: 'why-bugs', label: 'Connects it to the bugs: stale captured values or state shared by accident.' },
    ],
    hints: ['Which variable does each handler built in the loop read when it finally runs?'],
    explanation: 'Stale closures and accidentally shared state are top bugs in both React and Node. Asking "which variable does this function read, and who else can change it?" catches them.',
    skills: ['closures'],
  }),
  'closures-this/this-binding': explain({
    slug: 'explain-this-call-site', title: 'Explain: where `this` comes from',
    prompt: 'In 2–3 sentences, explain how `this` is decided for a method, why passing a method as a callback breaks it, and two ways to fix it.',
    solution: 'For a normal function or method, this is set by the call: obj.method() gives obj, but passing obj.method as a callback calls it bare, so this is undefined. Fix it by binding (obj.method.bind(obj)) or by passing an arrow that calls it, () => obj.method(); arrows keep the this around them.',
    rubric: [
      { id: 'call-site', label: 'Says `this` is decided at call time by how the function is called.' },
      { id: 'callback', label: 'Explains that a method passed as a callback loses its object.' },
      { id: 'fixes', label: 'Gives two fixes: bind, or an arrow function wrapper.' },
    ],
    hints: ['What is `this` inside `setTimeout(store.add, 0)`?'],
    explanation: 'Finding every call site of a method that uses `this` is the whole technique: one bare call is enough to break it.',
    skills: [],
  }),
  'async-order/event-loop': explain({
    slug: 'explain-real-async-order', title: 'Explain: predicting async order',
    prompt: 'In 2–3 sentences, explain the order in which synchronous code, promise callbacks and timers run, and how you decide whether two awaits run in sequence or in parallel.',
    solution: 'Synchronous code runs to the end first, then every queued promise callback (microtasks), and only then timers and I/O. Each await pauses only its own function. Two awaits in a row run one after the other; starting both promises first and awaiting Promise.all runs them in parallel.',
    rubric: [
      { id: 'queues', label: 'Orders sync code, then microtasks (promises), then timers.' },
      { id: 'await-pauses', label: 'Says `await` pauses only the current async function.' },
      { id: 'why-parallel', label: 'Explains sequential awaits vs starting promises first and awaiting them together.' },
    ],
    hints: ['When does the code after an `await` run, relative to a `setTimeout(…, 0)`?'],
    explanation: 'Reading async code by these rules lets you predict logs, find slow sequential loops and see where a race can happen, without running anything.',
    skills: ['async-control-flow'],
  }),
  'async-order/async-bugs': explain({
    slug: 'explain-async-bug-shapes', title: 'Explain: the common async bug shapes',
    prompt: 'In 2–3 sentences, name the async bug shapes this lesson hunts (lost errors, missing awaits, races) and say why a try/catch does not protect a promise it does not await.',
    solution: 'A missing await lets a promise escape: try/catch only sees rejections it awaits, so `return load()` inside try skips the catch and the error is lost. forEach with async callbacks does not wait. A race lets a slow old response overwrite a newer one unless each result is checked against the latest request.',
    rubric: [
      { id: 'missing-await', label: 'Explains that try/catch only catches rejections that are awaited.' },
      { id: 'shapes', label: 'Names at least two shapes: forEach not waiting, a race (stale response), a floating promise.' },
      { id: 'why-silent', label: 'Says these bugs are silent: no error, just wrong data or a lost failure.' },
    ],
    hints: ['When does the rejection of `load()` happen, relative to leaving the `try` block?'],
    explanation: 'Async bugs rarely crash; they return the wrong data or nothing. Knowing the shapes by name is what lets you spot them in a review.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  'crud-logic/list-endpoints': explain({
    slug: 'explain-list-pipeline', title: 'Explain: reading a list endpoint',
    prompt: 'In 2–3 sentences, explain the order of steps in a list endpoint and where its boundary bugs usually hide.',
    solution: 'A list endpoint parses and clamps the query, filters, sorts with a stable tie-break, and then slices out one page, counting the total before paging. The bugs sit on boundaries: page 1 must start at index 0, a partial last page still counts, a filter value of 0 is real, and page size needs a cap.',
    rubric: [
      { id: 'order', label: 'Gives the order: parse, filter, sort, then page (total before paging).' },
      { id: 'boundaries', label: 'Names boundary bugs: first page offset, partial last page, 0 as a value, missing caps.' },
      { id: 'why-stable', label: 'Says why a tie-break or the order matters: stable paging, correct totals.' },
    ],
    hints: ['What goes wrong if you page before you filter?'],
    explanation: 'Every CRUD app has list endpoints, and their bugs are almost all boundaries. Tracing page 1 and the last page by hand catches most of them.',
    skills: ['pagination'],
  }),
  'crud-logic/validation': explain({
    slug: 'explain-normalize-then-validate', title: 'Explain: normalize, then validate',
    prompt: 'In 2–3 sentences, explain why form values are normalized before they are checked, and name two traps of converting strings to numbers or booleans.',
    solution: 'Form values arrive as strings, so I trim and lowercase before testing them and store exactly what I tested. Number("") is 0, so an empty optional field needs its own rule, NaN passes any range check unless Number.isInteger rejects it, and "false" is a truthy string, so booleans need an explicit comparison.',
    rubric: [
      { id: 'normalize-first', label: 'Says to normalize (trim, case) before testing, and store the tested value.' },
      { id: 'traps', label: 'Names two traps: Number("") is 0, NaN passing ranges, or the truthy "false".' },
      { id: 'why', label: 'Explains the cost: valid users rejected or bad data stored.' },
    ],
    hints: ['What is `Number("")`, and what is `NaN < 1`?'],
    explanation: 'Validation bugs either reject good input or let bad input in. Both come from checking a different value than the one that gets stored.',
    skills: ['crud-validation'],
  }),
  'crud-logic/money-dates': explain({
    slug: 'explain-cents-and-dates', title: 'Explain: money in cents, dates as strings',
    prompt: 'In 2–3 sentences, explain why money is kept in integer cents, where rounding must happen, and when comparing ISO dates as strings is safe.',
    solution: 'Floating-point dollars drift (0.1 + 0.2 is not 0.3), so amounts stay integer cents and every percentage is rounded once, right after the division. ISO calendar dates compare correctly as strings only when every part is zero-padded, like 2026-03-08; a hand-built 2026-3-8 sorts wrongly.',
    rubric: [
      { id: 'cents', label: 'Says integer cents avoid floating-point drift.' },
      { id: 'rounding', label: 'Says to round once, after the division (no fractional cents).' },
      { id: 'padding', label: 'Explains that string date comparison needs zero-padded ISO dates.' },
    ],
    hints: ['Compare "2026-03-20" and "2026-3-8" character by character.'],
    explanation: 'Money and date bugs are cheap to write and expensive to ship. Both have simple rules that you can check line by line while reading.',
    skills: ['date-math'],
  }),
  'crud-auth/sessions-permissions': explain({
    slug: 'explain-deny-by-default', title: 'Explain: reading permission checks',
    prompt: 'In 2–3 sentences, explain what every permission grant needs besides the role, and how a check should treat an unknown role or an expired session.',
    solution: 'A grant needs a scope as well as a role: an admin may edit tasks of their own project, a member only their own tasks, so each rule checks the role and the resource with and. Anything unknown fails closed: an unknown role gets no permissions, and an expired or used credential is refused, never a crash.',
    rubric: [
      { id: 'scope', label: 'Says each grant checks the resource scope (project, owner), not only the role.' },
      { id: 'deny-default', label: 'Says unknown roles or expired/used credentials are denied (fail closed).' },
      { id: 'why', label: 'Explains the cost: users editing data they should not, or 500s instead of denials.' },
    ],
    hints: ['Read each condition aloud with "and" and with "or".'],
    explanation: 'Permission code is short and every operator matters. Reading it for scope and for the default answer catches the bugs that become security incidents.',
    skills: ['authorization'],
  }),
  'bug-hunt-lab/inventory-hunt': explain({
    slug: 'explain-hunt-by-invariant', title: 'Explain: hunting by invariant',
    prompt: 'In 2–3 sentences, explain how you hunt a bug from a symptom in an unfamiliar file, using the inventory lab as the example.',
    solution: 'I map the file first, then turn the symptom into the invariant it breaks, here free = stock minus held with each reservation counted once. Then I go straight to the code that owns that invariant (available and confirm) instead of scanning for odd-looking lines, because most real bugs look normal.',
    rubric: [
      { id: 'map', label: 'Mentions mapping the file before hunting.' },
      { id: 'invariant', label: 'Says to translate the symptom into the invariant it breaks.' },
      { id: 'why-owner', label: 'Explains going to the code that owns the invariant, because bugs rarely look odd.' },
    ],
    hints: ['Which rule does "free stock drops twice" break?'],
    explanation: 'Hunting by invariant scales to files you have never seen: the symptom tells you which rule broke, and the rule tells you where to look.',
    skills: ['debugging'],
  }),
};
