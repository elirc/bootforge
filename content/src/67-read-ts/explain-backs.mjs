import { writtenEx } from '../_lib.mjs';

// Wave 15 core shape for Reading TypeScript (c19b): one explain-back per core lesson. Each states one of the lesson's
// key ideas (content/key-ideas/read-ts.json) and puts its "why" in the rubric. Model answers are 200-350 characters.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills: ['code-reading', ...skills], starter: '', difficulty: 2, tier: 'core' });

export const EXPLAIN_BACKS = {
  'types-as-docs/signatures': explain({
    slug: 'explain-signatures', title: 'Explain: what a signature tells you',
    prompt: 'In 2–3 sentences, explain what you learn from a function\'s signature before reading its body (a union return, a generic constraint, a union parameter), and why a `default: return state` in a switch over a union hides bugs.',
    solution: 'A union return says every caller must handle each case, a generic constraint says which inputs are allowed, and a union parameter lists every shape the body must cover. A default that returns state makes the switch look complete, so a new union member falls through silently; a never check turns it into a compile error.',
    rubric: [
      { id: 'signature', label: 'Says the signature states what callers must handle and which inputs are allowed.' },
      { id: 'default-hides', label: 'Explains that a catch-all default lets a new union member fall through silently.' },
      { id: 'why-never', label: 'Says a `never` check makes the compiler report the missing case.' },
    ],
    hints: ['What happened when the `clear` action was added to the union?'],
    explanation: 'Reading types first narrows where a bug can be. Exhaustive switches let the compiler keep that map accurate as the union grows.',
    skills: ['discriminated-unions'],
  }),
  'types-as-docs/type-lies': explain({
    slug: 'explain-type-lies', title: 'Explain: where types lie',
    prompt: 'In 2–3 sentences, name the places where a TypeScript type can be false at runtime, and explain how parsing differs from casting.',
    solution: 'Types lie wherever the compiler was told to trust: as casts, ! assertions, any, and JSON.parse or res.json() results typed directly. Types are erased, so a cast converts nothing. Parsing starts from unknown, checks each field at runtime and builds a new object, after which the type is actually true.',
    rubric: [
      { id: 'places', label: 'Names casts, `!`, `any` and unchecked JSON as the places types can lie.' },
      { id: 'erased', label: 'Says types are erased, so a cast performs no check or conversion.' },
      { id: 'why-parse', label: 'Explains that parsing from unknown with runtime checks makes the type true.' },
    ],
    hints: ['What does `JSON.parse(body) as Order` check at runtime?'],
    explanation: 'When a TypeScript bug looks impossible, search for the places where the code told the compiler to stop checking. That is where the runtime value and the type part ways.',
    skills: ['type-narrowing'],
  }),
  'types-as-docs/compiler-errors': explain({
    slug: 'explain-compiler-errors', title: 'Explain: reading a compiler error',
    prompt: 'In 2–3 sentences, explain how you read a multi-line TypeScript error, and why making it go away with `as`, `!` or `any` is not a fix.',
    solution: 'Start at the last indented line, which names the exact member or type that does not fit, then read upward to see which assignment or call it belongs to, and fix the code or type there. A cast, ! or any silences the message but keeps the runtime bug the compiler found, so the crash moves to production.',
    rubric: [
      { id: 'read-order', label: 'Reads the error from its most specific (last) line back to the location.' },
      { id: 'fix-cause', label: 'Fixes the code or the type where the mismatch starts.' },
      { id: 'why-not-cast', label: 'Says casts, `!` and `any` hide the bug instead of fixing it.' },
    ],
    hints: ['Which line of the error names the member that is missing?'],
    explanation: 'Compiler errors are bug reports written before the code runs. Reading them precisely turns a wall of text into one concrete mismatch.',
    skills: ['type-narrowing'],
  }),
  'typed-crud/mappers': explain({
    slug: 'explain-mappers', title: 'Explain: mappers and partial updates',
    prompt: 'In 2–3 sentences, explain what makes a row-to-domain mapper pair correct, and why `Partial<T>` is not enough to describe a PATCH.',
    solution: 'toRow must be the exact inverse of toTask: null stays null, "no date" never becomes 1970 or an empty string, and flags compare explicitly. Partial<T> cannot tell a missing key from one present with undefined or null, so a patch loop must skip undefined, or it erases fields the user never touched.',
    rubric: [
      { id: 'inverse', label: 'Says the two mappers must be exact inverses, including empty values.' },
      { id: 'partial', label: 'Explains that Partial<T> cannot distinguish absent from undefined or null.' },
      { id: 'why-erase', label: 'Names the cost: wrong dates, broken filters or erased fields.' },
    ],
    hints: ['What does `Object.entries({ title: undefined })` return?'],
    explanation: 'Mappers sit on the boundary where nullable columns, JSON and forms meet. A round-trip test plus an explicit rule for "absent" covers most of their bugs.',
    skills: ['data-transformation'],
  }),
  'typed-crud/validators': explain({
    slug: 'explain-schema', title: 'Explain: what a schema library does',
    prompt: 'In 2–3 sentences, explain how a schema of small validators and combinators turns unknown input into a typed value, and why it must return what it parsed rather than the input.',
    solution: 'Each validator takes unknown input and a path and returns a Result: the parsed value or errors keyed by field path. Combinators such as object and optional build bigger validators, and the static type is inferred from the same schema. Returning the input would drop trimming and let unchecked fields pass straight through.',
    rubric: [
      { id: 'result', label: 'Says validators return a Result with the parsed value or path-keyed errors.' },
      { id: 'one-schema', label: 'Says the type comes from the same schema, so checks and types cannot drift.' },
      { id: 'why-parsed', label: 'Explains that returning the input loses transformations and lets unchecked data through.' },
    ],
    hints: ['Where does the trimmed title end up?'],
    explanation: 'Every schema library, zod or home-grown, is this pattern. Knowing its inside lets you predict the exact error path and value it will produce.',
    skills: ['crud-validation'],
  }),
  'typed-crud/services': explain({
    slug: 'explain-service-errors', title: 'Explain: typed errors in a service',
    prompt: 'In 2–3 sentences, explain why a service returns typed failures such as `not_found` and `forbidden`, where they become HTTP statuses, and why the order of the checks matters.',
    solution: 'Typed failures make each expected error a value the caller must handle, and one table maps each code to a status, so a forbidden never turns into a 401 that logs users out. The service checks scope first, then permission, then state: another team gets not_found and never learns the task exists.',
    rubric: [
      { id: 'typed', label: 'Says expected failures are typed values with codes the caller must handle.' },
      { id: 'one-map', label: 'Says codes map to statuses in one place.' },
      { id: 'why-order', label: 'Explains that checking scope before permission hides other teams\' records.' },
    ],
    hints: ['What should a user from another team learn about task 1?'],
    explanation: 'The service layer is where authorization and business rules live. Typed errors and a fixed check order make both visible when you read it.',
    skills: ['authorization', 'error-handling'],
  }),
  'typed-cache/query-cache': explain({
    slug: 'explain-query-cache', title: 'Explain: reading a query cache',
    prompt: 'In 2–3 sentences, explain what a correct cache key contains, when an entry counts as fresh, and what prefix invalidation must remove.',
    solution: 'The key must include every input of the query, such as project and page, or different queries share one entry. An entry is fresh while its age is below the TTL, and a hit means an entry exists, not that its value is truthy. Invalidating a prefix removes the exact key and the keys that extend it, nothing else.',
    rubric: [
      { id: 'key', label: 'Says the key must include every query input.' },
      { id: 'fresh', label: 'States freshness as age below the TTL, with a hit meaning "an entry exists".' },
      { id: 'why-stale', label: 'Explains the cost of each mistake: wrong data, stale lists or needless reloads.' },
    ],
    hints: ['What happens to a cached `0` if the check reads the value?'],
    explanation: 'Client caches fail quietly: they show plausible but wrong data. Reading keys, freshness and invalidation separately finds most of their bugs.',
    skills: ['caching'],
  }),
  'typed-apps/typed-state': explain({
    slug: 'explain-state-machine', title: 'Explain: typed state machines',
    prompt: 'In 2–3 sentences, explain why UI state is modelled as a discriminated union with a transition function, and which events a transition table must guard.',
    solution: 'A union of states such as idle, loading, success and error makes impossible mixes unrepresentable, and one transition function decides every change. Results that arrive late are the risk: resolve and reject must apply only while loading, or a response after reset brings old data back.',
    rubric: [
      { id: 'union', label: 'Says a discriminated union rules out impossible state combinations.' },
      { id: 'guard', label: 'Says late network events must be guarded by the current state.' },
      { id: 'why-late', label: 'Explains that an unguarded response resurrects old data after a reset.' },
    ],
    hints: ['What should happen to a response that arrives after the user pressed Clear?'],
    explanation: 'A transition table is easy to read cell by cell. Asking "can this event arrive in this state?" for every cell is how you review one.',
    skills: ['discriminated-unions', 'state-management'],
  }),
  'typed-apps/client-hunt': explain({
    slug: 'explain-typed-client', title: 'Explain: what a typed client really guarantees',
    prompt: 'In 2–3 sentences, explain why a typed API client is only as safe as its response handling, and what you check when reading one.',
    solution: 'The return type says Result of Ticket, but res.body as T trusts whatever the server sent, so the type is a promise nothing verified. I check how query values become strings, which statuses are retried, how nullable fields map (?? not ||), and that every failure, including a rejected transport, comes back in the promised shape.',
    rubric: [
      { id: 'trust', label: 'Says an unchecked cast on the body makes the type unverified.' },
      { id: 'checks', label: 'Names concrete checks: query building, retry statuses, nullable mapping.' },
      { id: 'why-shape', label: 'Explains that every failure path must return the promised Result shape.' },
    ],
    hints: ['What happens when the transport rejects instead of returning a status?'],
    explanation: 'API clients are boundaries in both directions. Reading every way a request can go wrong, and checking each one against the declared type, is how the gaps show up.',
    skills: ['error-handling', 'http-semantics'],
  }),
};
