import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import systemsView from './systems-view.mjs';

// ---------- Lesson: versioning-migration ----------

const versioningMigrationLesson = lesson(
  'versioning-migration',
  'Versioning & Payload Migration',
  `
## APIs are forever (to someone)

The moment a second client depends on your API, every change divides into two kinds. **Additive** changes are safe: adding an optional request field, adding a response field, adding a new endpoint — well-behaved clients ignore what they don't recognize. **Breaking** changes are everything else: renaming or removing a field, changing a type, making an optional field required, changing an error code's meaning. Breaking changes require either a new version (\`/v2/users\`, or a version header) or a migration period where both shapes work.

The practical skill is writing **migration transforms** — pure functions that move a payload from one schema version to the next:

\`\`\`js
// v1: { name: 'Ada Lovelace' }  →  v2: { firstName: 'Ada', lastName: 'Lovelace' }
function migrateUserV1toV2(user) {
  const { name, ...rest } = user;
  const idx = name.indexOf(' ');
  const firstName = idx === -1 ? name : name.slice(0, idx);
  const lastName = idx === -1 ? '' : name.slice(idx + 1);
  return { ...rest, firstName, lastName };
}
\`\`\`

Line by line: destructuring peels \`name\` off and keeps every other field in \`rest\` — migrations must not drop fields they don't know about. The split uses \`indexOf\`, not \`split(' ')[0]\`, so "Mary Jane Watson" keeps her full last name, and the \`-1\` branch defines the single-word case explicitly (\`lastName: ''\`) instead of leaving it \`undefined\`. The function is pure: same payload in, same payload out, no clock, no database — which is what makes migration chains testable and composable (v1→v2→v3 is just function composition).

With a \`schemaVersion\` field in stored payloads, old data migrates lazily: read it, apply each step until current, done.

### Common mistakes

- Renaming a field "because the new name is better" — that is a breaking change wearing a code-review halo.
- Migrations that rebuild the object field-by-field and silently drop everything unlisted — spread the rest.
- Guessing a payload's version from its shape in PRODUCTION code (fine as a fallback; fragile as the primary mechanism — store \`schemaVersion\`).
`,
  [
    quiz({
      slug: 'quiz-nonbreaking',
      prompt: 'Which change is NON-breaking for existing API clients?',
      options: [
        'Adding a new OPTIONAL field to the response',
        'Renaming `name` to `fullName`',
        'Changing `id` from number to string',
        'Making the optional `email` field required on requests',
      ],
      answer: 0,
      skills: ['api-evolution'],
      explanation:
        'Clients that follow the robustness convention ignore unknown response fields, so additions land silently. The other three each break someone: a rename makes old readers see `undefined`, a type change breaks parsers and comparisons, and a new requirement rejects requests that were valid yesterday. The asymmetry — add freely, never remove/rename/retype — is the core rule of API evolution.',
    }),
    quiz({
      slug: 'quiz-breaking',
      prompt: 'Your mobile app (shipped, slow to update) reads `user.name`. The team wants `firstName`/`lastName` instead. The safe evolution path is:',
      options: [
        'Rename in place — the app team can hotfix',
        'Add the new fields alongside `name`, keep serving both during a deprecation window, remove `name` only in a new API version',
        'Return both shapes at random for a while, to smoke out broken clients before making the rename permanent for every caller',
        'Block old app versions at the load balancer',
      ],
      answer: 1,
      skills: ['api-evolution'],
      explanation:
        'Expand-then-contract: ADD the new shape (non-breaking), run both during a deprecation window while clients migrate at their own pace, and only CONTRACT (drop `name`) behind a version bump once telemetry says nobody reads it. Shipped binaries cannot be hotfixed on your schedule — the server carries the compatibility burden because it is the only party that deploys instantly.',
    }),
    quiz({
      slug: 'quiz-version-placement',
      prompt: 'URL versioning (`/v1/users`) versus header versioning (`Api-Version: 2024-06-01`) — which tradeoff is REAL?',
      options: [
        'URL versions are visible, cacheable, and trivially routable, but ugly and viral (every link carries them); header versions keep URLs clean and stable but are invisible in logs/browsers and easy to forget to send',
        'Header versioning is impossible with JSON APIs',
        'URL versioning cannot coexist with query parameters',
        'There is no difference — they are isomorphic in every respect',
      ],
      answer: 0,
      skills: ['api-evolution'],
      explanation:
        'Both work at scale (Stripe uses dated header versions; countless APIs use /v1/). The genuine tradeoff is visibility versus permanence: a URL version shows up in every log line, cache key, and pasted curl command, but also infects every stored link; a header keeps one canonical URL per resource while hiding the version from anything that only sees URLs. Teams pick based on which failure mode they would rather debug.',
    }),
    outputEx({
      slug: 'output-migration-spread',
      code: code`
        const v1 = { name: 'Ada Lovelace', email: 'ada@example.com' };
        const idx = v1.name.indexOf(' ');
        const { name, ...rest } = v1;
        const v2 = { ...rest, firstName: name.slice(0, idx), lastName: name.slice(idx + 1) };
        console.log(v2.firstName);
        console.log(v2.lastName);
        console.log('name' in v2);
        console.log(v2.email);
      `,
      skills: ['api-evolution'],
      hints: ['Destructuring with ...rest removes one key and keeps the others.'],
      explanation:
        'The `{ name, ...rest }` destructuring is the clean "rename/remove one field" idiom: `name` is peeled off (so `\'name\' in v2` is false), while `email` and anything else ride through in `rest` untouched. Migrations written this way survive payloads that have more fields than the migration author remembered.',
    }),
    fnEx({
      slug: 'migrate-v1-v2',
      title: 'v1 → v2: split the name',
      prompt: code`
        Export \`migrateUserV1toV2(user)\`: v1 payloads have \`name\`; v2 replaces it with \`firstName\` (text before the FIRST space) and \`lastName\` (everything after it; \`''\` when there is no space). All other fields pass through unchanged; do not mutate the input.
      `,
      fn: 'migrateUserV1toV2',
      cases: [
        { args: [{ id: 1, name: 'Ada Lovelace', email: 'ada@x.io' }], expect: { id: 1, firstName: 'Ada', lastName: 'Lovelace', email: 'ada@x.io' } },
        { args: [{ id: 2, name: 'Prince' }], expect: { id: 2, firstName: 'Prince', lastName: '' } },
        { args: [{ id: 3, name: 'Mary Jane Watson' }], expect: { id: 3, firstName: 'Mary', lastName: 'Jane Watson' } },
      ],
      difficulty: 2,
      skills: ['api-evolution'],
      starter: 'export function migrateUserV1toV2(user) {\n  // your code here\n}\n',
      solution: code`
        export function migrateUserV1toV2(user) {
          const { name, ...rest } = user;
          const idx = name.indexOf(' ');
          const firstName = idx === -1 ? name : name.slice(0, idx);
          const lastName = idx === -1 ? '' : name.slice(idx + 1);
          return { ...rest, firstName, lastName };
        }
      `,
      hints: [
        'Destructure { name, ...rest } so unknown fields survive.',
        "Split on the FIRST space only — indexOf + two slices, not split(' ').",
        'Define the no-space case explicitly: lastName is the empty string.',
      ],
      explanation:
        "Splitting on the FIRST space (not every space) is the difference between a migration and a data-mangler: 'Mary Jane Watson' keeps her compound last name. The explicit `''` for single-word names makes the v2 schema total — every v1 payload has a defined image, no `undefined` fields that would themselves break v2 consumers. The rest-spread keeps the function honest about fields it never heard of.",
    }),
    fnEx({
      slug: 'migrate-v2-v1',
      title: 'v2 → v1: the down-migration',
      prompt:
        "Export `migrateUserV2toV1(user)` for serving OLD clients from new data: replace `firstName`/`lastName` with `name` — the two joined with a space, trimmed (so an empty lastName leaves no trailing space). Other fields pass through.",
      fn: 'migrateUserV2toV1',
      cases: [
        { args: [{ id: 1, firstName: 'Ada', lastName: 'Lovelace', email: 'a@x.io' }], expect: { id: 1, name: 'Ada Lovelace', email: 'a@x.io' } },
        { args: [{ id: 2, firstName: 'Prince', lastName: '' }], expect: { id: 2, name: 'Prince' } },
        { args: [{ id: 3, firstName: 'Grace', lastName: 'Hopper', role: 'admin', email: 'g@x.io' }], expect: { id: 3, name: 'Grace Hopper', role: 'admin', email: 'g@x.io' }, label: 'other fields pass through' },
        { args: [{ id: 4, firstName: '', lastName: 'Cher' }], expect: { id: 4, name: 'Cher' }, label: 'an empty first name leaves no leading space' },
      ],
      difficulty: 2,
      skills: ['api-evolution'],
      starter: 'export function migrateUserV2toV1(user) {\n  // your code here\n}\n',
      solution: code`
        export function migrateUserV2toV1(user) {
          const { firstName, lastName, ...rest } = user;
          return { ...rest, name: (firstName + ' ' + lastName).trim() };
        }
      `,
      hints: ["Remove the two new fields from the copy and add the old combined one. Think about an empty lastName.", 'Peel both new fields off with destructuring; join and trim handles the empty lastName.'],
      explanation:
        "Down-migrations are what let v1 clients keep working while the stored data moves to v2: the server migrates on the way OUT. The `trim()` quietly handles the `lastName: ''` case — 'Prince ' with a trailing space would be a subtle contract violation that only shows up in exact-match tests (like this one). Note the pair v1→v2→v1 is lossy only where v1 itself was ambiguous.",
    }),
    fnEx({
      slug: 'add-defaults',
      title: 'Default new fields',
      prompt:
        "Export `addDefaults(payload, defaults)` returning a new object where every key MISSING from the payload (strictly `undefined` — a present `null` stays) is filled from `defaults`. Existing values are never overwritten.",
      fn: 'addDefaults',
      cases: [
        { args: [{ name: 'Ada' }, { role: 'member', active: true }], expect: { name: 'Ada', role: 'member', active: true } },
        { args: [{ name: 'Ada', role: 'admin' }, { role: 'member' }], expect: { name: 'Ada', role: 'admin' } },
        { args: [{ role: null }, { role: 'member' }], expect: { role: null } },
        { args: [{}, {}], expect: {} },
      ],
      difficulty: 2,
      skills: ['api-evolution'],
      starter: 'export function addDefaults(payload, defaults) {\n  // your code here\n}\n',
      solution: code`
        export function addDefaults(payload, defaults) {
          const out = { ...payload };
          for (const [key, value] of Object.entries(defaults)) {
            if (out[key] === undefined) out[key] = value;
          }
          return out;
        }
      `,
      hints: ['Copy the payload first, then fill only undefined slots.', 'null is a VALUE (someone set it); undefined is absence. Only absence gets a default.'],
      explanation:
        'Adding a field with a default is THE standard non-breaking schema addition, and this helper is its engine: old payloads gain the field at read time, new payloads keep whatever they said. The null/undefined distinction is deliberate — `role: null` means someone explicitly cleared it, and bulldozing that with a default would corrupt intent. (Note `{ ...defaults, ...payload }` would do the same except for that null rule — which is exactly why the loop exists.)',
    }),
    fnEx({
      slug: 'detect-version',
      title: 'Shape-sniff the version',
      prompt:
        "Export `detectVersion(payload)` as a FALLBACK for payloads stored before `schemaVersion` existed: a payload with a `firstName` field → `2`; else one with a `name` field → `1`; else `null`.",
      fn: 'detectVersion',
      cases: [
        { args: [{ firstName: 'Ada', lastName: 'L' }], expect: 2 },
        { args: [{ name: 'Ada Lovelace' }], expect: 1 },
        { args: [{ email: 'a@x.io' }], expect: null },
      ],
      difficulty: 2,
      skills: ['api-evolution'],
      starter: 'export function detectVersion(payload) {\n  // your code here\n}\n',
      solution: code`
        export function detectVersion(payload) {
          if ('firstName' in payload) return 2;
          if ('name' in payload) return 1;
          return null;
        }
      `,
      hints: ["Check for the NEWEST version's marker field first.", "'key' in obj tests presence even when the value is falsy."],
      explanation:
        'Newest-first ordering matters: a hypothetical payload carrying both markers is most plausibly the newer shape mid-migration. The `in` operator (rather than truthiness) keeps `firstName: \'\'` detectable. And `null` for "neither" is the honest answer — guessing a version for an unrecognizable payload just moves the crash downstream. This is why new schemas embed `schemaVersion` explicitly: sniffing is forensics, not design.',
    }),
    fnEx({
      slug: 'alias-field',
      title: 'Deprecation window: serve both names',
      prompt:
        "Export `aliasField(obj, from, to)` for deprecation windows: when `from` exists on the object, return a copy that ALSO has `to` with the same value (old key kept). When `from` is absent, return a plain copy.",
      fn: 'aliasField',
      cases: [
        { args: [{ contact_email: 'a@x.io', id: 1 }, 'contact_email', 'contactEmail'], expect: { contact_email: 'a@x.io', id: 1, contactEmail: 'a@x.io' } },
        { args: [{ id: 1 }, 'contact_email', 'contactEmail'], expect: { id: 1 } },
        { args: [{ count: 0, id: 2 }, 'count', 'total'], expect: { count: 0, id: 2, total: 0 }, label: 'a falsy value is still aliased' },
      ],
      difficulty: 2,
      skills: ['api-evolution'],
      starter: 'export function aliasField(obj, from, to) {\n  // your code here\n}\n',
      solution: code`
        export function aliasField(obj, from, to) {
          if (!(from in obj)) return { ...obj };
          return { ...obj, [to]: obj[from] };
        }
      `,
      hints: ["Return a copy either way. The new key is added only when the old key exists, whatever its value.", 'Computed property name: { ...obj, [to]: obj[from] }.'],
      explanation:
        'Serving both the old and new name simultaneously is the "expand" half of expand-then-contract: old clients keep reading `contact_email`, new clients adopt `contactEmail`, and nobody is broken while the window is open. The copy-always behavior (even when nothing is aliased) keeps the function safe to drop into a response pipeline — callers always get a fresh object.',
    }),
    fnEx({
      slug: 'migrate-settings',
      title: 'Migrate stored settings, and refuse the future',
      prompt: code`
        A mobile app syncs a settings document that carries \`schemaVersion\`. This server understands versions 1–3, but users on a NEWER app build can send version 4+. Export \`migrateSettings(doc)\`:
        - **1 → 2**: replace the boolean \`darkMode\` with \`theme: 'dark'\` (true) or \`theme: 'light'\` (false). Remove \`darkMode\`.
        - **2 → 3**: add \`fontSize: 14\` unless \`fontSize\` is already present.
        - Success → \`{ ok: true, value }\` where \`value\` has \`schemaVersion: 3\`.
        - \`schemaVersion\` an integer greater than 3 → \`{ ok: false, code: 'too-new' }\`. Do NOT downgrade data you do not understand.
        - Missing, non-integer, or below 1 → \`{ ok: false, code: 'unknown-version' }\`.

        Never mutate the input.
      `,
      fn: 'migrateSettings',
      cases: [
        { args: [{ schemaVersion: 1, darkMode: true, lang: 'en' }], expect: { ok: true, value: { schemaVersion: 3, lang: 'en', theme: 'dark', fontSize: 14 } } },
        { args: [{ schemaVersion: 1, darkMode: false }], expect: { ok: true, value: { schemaVersion: 3, theme: 'light', fontSize: 14 } } },
        { args: [{ schemaVersion: 2, theme: 'dark', fontSize: 18 }], expect: { ok: true, value: { schemaVersion: 3, theme: 'dark', fontSize: 18 } } },
        { args: [{ schemaVersion: 3, theme: 'light', fontSize: 12 }], expect: { ok: true, value: { schemaVersion: 3, theme: 'light', fontSize: 12 } } },
        { args: [{ schemaVersion: 4, theme: 'dark', layout: 'compact' }], expect: { ok: false, code: 'too-new' } },
        { args: [{ theme: 'dark' }], expect: { ok: false, code: 'unknown-version' } },
        { args: [{ schemaVersion: 1.5 }], expect: { ok: false, code: 'unknown-version' } },
        { args: [{ schemaVersion: 0 }], expect: { ok: false, code: 'unknown-version' } },
      ],
      difficulty: 2,
      skills: ['api-evolution', 'immutability'],
      reviewOf: 'api-design/evolution-robustness/versioning-migration/migrate-to-latest',
      starter: 'export function migrateSettings(doc) {\n  // your code here\n}\n',
      solution: code`
        export function migrateSettings(doc) {
          const v = doc.schemaVersion;
          if (!Number.isInteger(v) || v < 1) return { ok: false, code: 'unknown-version' };
          if (v > 3) return { ok: false, code: 'too-new' };
          let cur = { ...doc };
          if (cur.schemaVersion === 1) {
            const { darkMode, ...rest } = cur;
            cur = { ...rest, theme: darkMode ? 'dark' : 'light', schemaVersion: 2 };
          }
          if (cur.schemaVersion === 2) {
            cur = { ...cur, schemaVersion: 3 };
            if (cur.fontSize === undefined) cur.fontSize = 14;
          }
          return { ok: true, value: cur };
        }
      `,
      hints: [
        'Classify the version first: not an integer or below 1 is unknown; above 3 is too new.',
        'Use sequential ifs so a v1 document flows through 1 → 2 and then 2 → 3.',
        'Destructure darkMode out ({ darkMode, ...rest }) so the old key is really gone, then spread into new objects at each step.',
      ],
      explanation:
        'The new failure case is a document from the FUTURE. Migrations only know how to move forward, so a v4 document written by a newer client must be refused, not "migrated" to v3. Treating it as v3 would silently drop fields like `layout` the next time it is saved. Separating `too-new` from `unknown-version` lets the caller respond differently (ask the user to update the app versus reject garbage). The sequential-if chain and copy-per-step keep the input untouched.',
    }),
    fnEx({
      slug: 'migrate-to-latest',
      title: 'Challenge: the migration chain',
      prompt: code`
        Export \`migrateToLatest(payload)\` for payloads carrying \`schemaVersion\` (1, 2, or 3). Apply each step in order until version 3:
        - **1 → 2**: split \`name\` into \`firstName\`/\`lastName\` (first-space rule, \`''\` when single word).
        - **2 → 3**: rename \`email\` → \`contactEmail\` (when present) and add \`role: 'member'\` unless a role exists.
        - Already version 3 → return an (updated-version) copy unchanged otherwise.
        - Any other/missing \`schemaVersion\` → \`null\`.

        The result always has \`schemaVersion: 3\`. Never mutate the input.
      `,
      fn: 'migrateToLatest',
      cases: [
        {
          args: [{ schemaVersion: 1, name: 'Ada Lovelace', email: 'ada@x.io' }],
          expect: { schemaVersion: 3, firstName: 'Ada', lastName: 'Lovelace', contactEmail: 'ada@x.io', role: 'member' },
        },
        {
          args: [{ schemaVersion: 2, firstName: 'Grace', lastName: 'Hopper', email: 'g@navy.mil', role: 'admin' }],
          expect: { schemaVersion: 3, firstName: 'Grace', lastName: 'Hopper', contactEmail: 'g@navy.mil', role: 'admin' },
        },
        {
          args: [{ schemaVersion: 3, firstName: 'A', lastName: 'B', contactEmail: 'a@b.c', role: 'member' }],
          expect: { schemaVersion: 3, firstName: 'A', lastName: 'B', contactEmail: 'a@b.c', role: 'member' },
        },
        { args: [{ schemaVersion: 9 }], expect: null },
        { args: [{ name: 'No Version' }], expect: null },
      ],
      difficulty: 3,
      skills: ['api-evolution'],
      starter: 'export function migrateToLatest(payload) {\n  // your code here\n}\n',
      solution: code`
        function v1toV2(p) {
          const { name, ...rest } = p;
          const idx = name.indexOf(' ');
          return {
            ...rest,
            firstName: idx === -1 ? name : name.slice(0, idx),
            lastName: idx === -1 ? '' : name.slice(idx + 1),
            schemaVersion: 2,
          };
        }
        function v2toV3(p) {
          const { email, ...rest } = p;
          const out = { ...rest, schemaVersion: 3 };
          if (email !== undefined) out.contactEmail = email;
          if (out.role === undefined) out.role = 'member';
          return out;
        }
        export function migrateToLatest(payload) {
          if (![1, 2, 3].includes(payload.schemaVersion)) return null;
          let current = { ...payload };
          if (current.schemaVersion === 1) current = v1toV2(current);
          if (current.schemaVersion === 2) current = v2toV3(current);
          return current;
        }
      `,
      hints: [
        'Write each step as its own small function that also bumps schemaVersion; chain them with ifs that re-check the version.',
        'The 1→2 payload must then flow through 2→3 — sequential ifs (not else-if) give you the chain for free.',
        'Validate schemaVersion against the known set FIRST; unknown versions are null, not a guess.',
      ],
      explanation:
        'The sequential-if chain is the elegant trick: a v1 payload is migrated to v2 by the first if, and — now genuinely being v2 — flows straight into the second. Each step is a pure function that bumps the version it produces, so the chain extends to v4 by writing one function and one if. Rejecting unknown versions up front is the safety rail: migrating a payload you misidentify corrupts it permanently, while returning null lets the caller 400 or quarantine it.',
    }),
  ]
);

// ---------- Lesson: idempotency-etags ----------

const idempotencyEtagsLesson = lesson(
  'idempotency-etags',
  'Idempotency & Optimistic Concurrency',
  `
## Networks retry; design for it

A client POSTs "charge $20", the response times out. Did the charge happen? The client cannot know — and both guesses are wrong: retrying may double-charge, not retrying may lose the sale. HTTP's answer has two parts.

**Method semantics**: GET, PUT, and DELETE are defined as *idempotent* — doing them twice equals doing them once (replacing a resource with the same body twice leaves the same resource). POST is not. So the gap is: how do you retry a POST safely?

**Idempotency keys**: the client generates a unique key per logical operation and sends it as a header. The server keeps a map \`key → first response\`. Seeing a known key, it **replays** the stored response without redoing the work. As a pure state transition:

\`\`\`js
function idempotentStep(store, key, response) {
  if (key in store) {
    return { store: { ...store }, response: store[key], replayed: true };
  }
  return { store: { ...store, [key]: response }, response, replayed: false };
}
\`\`\`

Line by line: a known key returns the *stored* response — the newly computed one is discarded, because the first answer is THE answer. An unknown key records its response and returns it. Both paths build a new store object instead of mutating — same payload in, same answer out, trivially testable.

The sibling problem is **lost updates**: two editors GET a document, both PATCH, second write silently erases the first. The fix is optimistic concurrency: resources carry a version (surfaced as an \`ETag\` header like \`"v3"\`), writes must send \`If-Match\` with the version they edited, and a stale version gets \`412 Precondition Failed\` instead of overwriting.

### Common mistakes

- Keying idempotency on the URL or body hash instead of a client-generated key — two legitimately identical orders collide.
- Returning an error on replay — replay is SUCCESS; the client finally gets its lost answer.
- Accepting writes without \`If-Match\` on resources that support it (the spec's answer: \`428 Precondition Required\`).
`,
  [
    quiz({
      slug: 'quiz-idempotent-methods',
      prompt: 'Which methods does HTTP define as idempotent (twice = once)?',
      options: [
        'GET, PUT, DELETE — but not POST',
        'Only GET',
        'All of them — HTTP guarantees it',
        'POST and PATCH',
      ],
      answer: 0,
      skills: ['idempotency', 'http-semantics'],
      explanation:
        'Replacing a resource with the same representation twice (PUT) or deleting it twice (DELETE — the second is a no-op/404) converges to the same state; GET never changes state at all. POST means "do this operation", and doing it twice does it twice — which is exactly why POST retries need idempotency keys layered on top.',
    }),
    quiz({
      slug: 'quiz-idempotency-key',
      prompt: 'What does an Idempotency-Key header actually buy the client?',
      options: [
        'Faster responses via caching',
        'Safe retries of non-idempotent requests: a timed-out POST can be resent with the same key, and the server will replay the first outcome instead of repeating the work',
        'Encryption of the request body',
        'Priority routing',
      ],
      answer: 1,
      skills: ['idempotency'],
      explanation:
        "The key converts 'did my charge go through?' from an unanswerable question into a safe retry: if the first attempt completed, the retry replays its stored response (no second charge); if it never arrived, the retry simply runs first. The client wins either way — which is why payment APIs (Stripe most famously) require exactly this header.",
    }),
    quiz({
      slug: 'quiz-if-match',
      prompt: 'A client GETs a document (ETag `"v3"`), edits it, and PATCHes with `If-Match: "v3"`. Meanwhile someone else saved, making it `"v4"`. What happens to the PATCH?',
      options: [
        'It wins — last write always wins',
        'The server answers `412 Precondition Failed`; the client must re-GET, re-apply its edit, and retry with the fresh ETag',
        'The server merges both edits automatically',
        'It is queued on the server until the other client releases its edit lock, then applied automatically on top of their change',
      ],
      answer: 1,
      skills: ['idempotency', 'http-semantics'],
      explanation:
        "That 412 IS the feature: without it the PATCH would silently erase the other editor's work (the lost-update problem). Optimistic concurrency assumes conflicts are rare, lets everyone work lock-free, and detects the collision at write time by comparing versions. The recovery loop — re-fetch, re-apply, retry — is the client's half of the contract.",
    }),
    outputEx({
      slug: 'output-idempotent-replay',
      code: code`
        function step(store, key, response) {
          if (key in store) return { store: { ...store }, response: store[key], replayed: true };
          return { store: { ...store, [key]: response }, response, replayed: false };
        }
        const first = step({}, 'key-abc', { status: 201, id: 1 });
        console.log(first.replayed);
        const second = step(first.store, 'key-abc', { status: 201, id: 999 });
        console.log(second.replayed);
        console.log(second.response.id);
      `,
      skills: ['idempotency'],
      hints: ['The second call passes a DIFFERENT response — which one comes back?'],
      explanation:
        'The second call tried to record `id: 999`, but the key was known — so the STORED response (`id: 1`) came back and the new one was discarded. That discard is the whole mechanism: the first completed answer is permanently THE answer for that key, no matter what a retry computes.',
    }),
    fnEx({
      slug: 'etag-for',
      title: 'Version → ETag',
      prompt:
        'Export `etagFor(resource)` returning the quoted ETag for a resource with a numeric `version`: `{ version: 3 }` → `\'"v3"\'` — the DOUBLE QUOTES are part of the ETag value, as in real HTTP.',
      fn: 'etagFor',
      cases: [
        { args: [{ id: 1, version: 3 }], expect: '"v3"' },
        { args: [{ id: 2, version: 12 }], expect: '"v12"' },
        { args: [{ id: 3, version: 1 }], expect: '"v1"' },
      ],
      difficulty: 2,
      skills: ['idempotency', 'http-semantics'],
      starter: 'export function etagFor(resource) {\n  // your code here\n}\n',
      solution: "export function etagFor(resource) {\n  return '\"v' + resource.version + '\"';\n}",
      hints: ["The double quotes are part of the returned string, not just JavaScript syntax.", 'String concatenation with embedded double quotes: \'"v\' + version + \'"\'.'],
      explanation:
        "ETags are opaque quoted strings on the wire — `ETag: \"v3\"` — and the quotes are part of the value a client must echo back in If-Match, which is why this function bakes them in. Deriving the tag from a version counter is the simplest correct scheme: every write bumps the version, so equal tags mean genuinely unchanged state. (Content hashes are the other common scheme; same contract.)",
    }),
    fnEx({
      slug: 'check-if-match',
      title: 'Evaluate If-Match',
      prompt: code`
        Export \`checkIfMatch(currentEtag, ifMatch)\` returning one of three verdicts:
        - \`ifMatch\` is \`null\`/\`undefined\` → \`'missing'\` (the client sent no precondition)
        - \`ifMatch\` is \`'*'\` or strictly equals \`currentEtag\` → \`'ok'\`
        - anything else → \`'stale'\`
      `,
      fn: 'checkIfMatch',
      cases: [
        { args: ['"v3"', '"v3"'], expect: 'ok' },
        { args: ['"v3"', '"v2"'], expect: 'stale' },
        { args: ['"v3"', null], expect: 'missing' },
        { args: ['"v3"', '*'], expect: 'ok' },
      ],
      difficulty: 2,
      skills: ['idempotency', 'http-semantics'],
      starter: 'export function checkIfMatch(currentEtag, ifMatch) {\n  // your code here\n}\n',
      solution: code`
        export function checkIfMatch(currentEtag, ifMatch) {
          if (ifMatch === null || ifMatch === undefined) return 'missing';
          if (ifMatch === '*' || ifMatch === currentEtag) return 'ok';
          return 'stale';
        }
      `,
      hints: ['Three verdicts, three branches — missing is checked first.', "'*' means 'match anything that exists' in the RFC."],
      explanation:
        "The three-way verdict (not a boolean) is the design point: 'missing' and 'stale' demand DIFFERENT responses — 428 Precondition Required versus 412 Precondition Failed — so collapsing them into false would throw away the distinction the status codes exist to express. The `*` wildcard is RFC behavior: 'proceed as long as the resource exists', used for lost-update-safe upserts.",
    }),
    codeEx({
      slug: 'idempotent-step',
      title: 'The idempotency step',
      prompt: code`
        Export \`idempotentStep(store, key, response)\` — the pure state transition from this lesson:
        - Known key → \`{ store, response: <the STORED response>, replayed: true }\`.
        - New key → \`{ store, response, replayed: false }\` with the response recorded under the key.

        Both paths must return a NEW store object; the input store must never be mutated.
      `,
      difficulty: 2,
      skills: ['idempotency', 'reducers'],
      starter: 'export function idempotentStep(store, key, response) {\n  // your code here\n}\n',
      solution: code`
        export function idempotentStep(store, key, response) {
          if (key in store) {
            return { store: { ...store }, response: store[key], replayed: true };
          }
          return { store: { ...store, [key]: response }, response, replayed: false };
        }
      `,
      tests: [
        {
          name: 'new key records and returns the response',
          code: "assert.equal(typeof mod.idempotentStep, 'function', 'export idempotentStep'); const r = mod.idempotentStep({}, 'k1', { status: 201, body: { id: 1 } }); assert.deepStrictEqual(r, { store: { k1: { status: 201, body: { id: 1 } } }, response: { status: 201, body: { id: 1 } }, replayed: false });",
        },
        {
          name: 'known key replays the STORED response',
          code: "const s = { k1: { status: 201, body: { id: 1 } } }; const r = mod.idempotentStep(s, 'k1', { status: 201, body: { id: 999 } }); assert.equal(r.replayed, true); assert.deepStrictEqual(r.response, { status: 201, body: { id: 1 } }, 'must return the stored response, not the new one'); assert.deepStrictEqual(r.store, s);",
        },
        {
          name: 'does not mutate the input store',
          code: "const s = {}; mod.idempotentStep(s, 'a', { status: 200 }); assert.deepStrictEqual(s, {}, 'input store must stay empty');",
        },
        {
          name: 'distinct keys accumulate',
          code: "const r1 = mod.idempotentStep({}, 'a', { status: 201, body: 1 }); const r2 = mod.idempotentStep(r1.store, 'b', { status: 201, body: 2 }); assert.deepStrictEqual(Object.keys(r2.store).sort(), ['a', 'b']);",
        },
      ],
      hints: [
        "'key in store' decides replay vs record.",
        'Spread the store on BOTH paths — the replay path also returns a copy.',
        'On replay, the response argument is deliberately ignored in favor of store[key].',
      ],
      explanation:
        'Modeling the store as an explicit parameter (instead of a module-level Map) is what makes this testable and deterministic — the function is a pure transition `(state, event) → (state2, output)`, the same shape as a reducer. The replay path discarding the freshly computed response is the business rule: whatever the first execution answered is the permanent answer for that key, even if a retry would compute something newer.',
    }),
    fnEx({
      slug: 'conditional-update',
      title: 'Update with If-Match',
      prompt: code`
        Export \`conditionalUpdate(resource, ifMatch, changes)\` where \`resource\` has a numeric \`version\` (current ETag \`'"v' + version + '"'\`):
        - \`ifMatch\` \`null\`/\`undefined\` → \`{ status: 428, resource }\` (unchanged — precondition required).
        - \`ifMatch\` neither \`'*'\` nor the current ETag → \`{ status: 412, resource }\` (unchanged — stale).
        - Otherwise → \`{ status: 200, resource: { ...resource, ...changes, version: version + 1 } }\`.
      `,
      fn: 'conditionalUpdate',
      cases: [
        {
          args: [{ id: 1, title: 'Draft', version: 3 }, '"v3"', { title: 'Final' }],
          expect: { status: 200, resource: { id: 1, title: 'Final', version: 4 } },
        },
        {
          args: [{ id: 1, title: 'Draft', version: 4 }, '"v3"', { title: 'Mine!' }],
          expect: { status: 412, resource: { id: 1, title: 'Draft', version: 4 } },
        },
        {
          args: [{ id: 1, title: 'Draft', version: 3 }, null, { title: 'Sneaky' }],
          expect: { status: 428, resource: { id: 1, title: 'Draft', version: 3 } },
        },
        {
          args: [{ id: 1, title: 'Draft', version: 3 }, '*', { title: 'Wildcard' }],
          expect: { status: 200, resource: { id: 1, title: 'Wildcard', version: 4 } },
        },
      ],
      difficulty: 2,
      skills: ['idempotency', 'http-semantics'],
      starter: 'export function conditionalUpdate(resource, ifMatch, changes) {\n  // your code here\n}\n',
      solution: code`
        export function conditionalUpdate(resource, ifMatch, changes) {
          if (ifMatch === null || ifMatch === undefined) return { status: 428, resource };
          const current = '"v' + resource.version + '"';
          if (ifMatch !== '*' && ifMatch !== current) return { status: 412, resource };
          return { status: 200, resource: { ...resource, ...changes, version: resource.version + 1 } };
        }
      `,
      hints: [
        'Order: missing precondition (428), stale (412), then the successful update.',
        'The success path bumps version AFTER applying changes — spread order matters.',
      ],
      explanation:
        'The spread order on the success path is load-bearing: `{ ...resource, ...changes, version: version + 1 }` applies the edit, then the version bump wins over anything `changes` might have claimed about `version` — clients do not get to set version numbers. Requiring the precondition outright (428 instead of just-allow-it) is the strict-but-honest stance for resources where lost updates are expensive: it forces every writer into the ETag discipline.',
    }),
    fnEx({
      slug: 'if-none-match-get',
      title: 'Conditional GET (304)',
      prompt: code`
        Export \`conditionalGet(resource, ifNoneMatch)\` — the caching twin: the current ETag is \`'"v' + resource.version + '"'\`.
        - \`ifNoneMatch\` equals the current ETag → \`{ status: 304 }\` (no body — the client's copy is current).
        - Otherwise → \`{ status: 200, etag: <current>, body: resource }\`.
      `,
      fn: 'conditionalGet',
      cases: [
        { args: [{ id: 1, title: 'Doc', version: 3 }, '"v3"'], expect: { status: 304 } },
        { args: [{ id: 1, title: 'Doc', version: 3 }, '"v2"'], expect: { status: 200, etag: '"v3"', body: { id: 1, title: 'Doc', version: 3 } } },
        { args: [{ id: 1, title: 'Doc', version: 3 }, null], expect: { status: 200, etag: '"v3"', body: { id: 1, title: 'Doc', version: 3 } } },
      ],
      difficulty: 2,
      skills: ['idempotency', 'http-semantics'],
      starter: 'export function conditionalGet(resource, ifNoneMatch) {\n  // your code here\n}\n',
      solution: code`
        export function conditionalGet(resource, ifNoneMatch) {
          const etag = '"v' + resource.version + '"';
          if (ifNoneMatch === etag) return { status: 304 };
          return { status: 200, etag, body: resource };
        }
      `,
      hints: ["Build the current ETag the same way etagFor does, then compare it with what the client sent.", 'Matching tag → 304 and nothing else; anything else → full 200 with the fresh etag.'],
      explanation:
        "Same version mechanism, opposite polarity: If-Match says 'proceed only if UNCHANGED' (writes), If-None-Match says 'send only if CHANGED' (reads). The 304 carries no body by definition — the entire payload saved is the point — so the client re-uses its cached copy and just refreses its ETag bookkeeping. One version counter powers safe writes AND cheap polling.",
    }),
    fnEx({
      slug: 'check-idempotency',
      title: 'Same key, different request',
      prompt: code`
        A payments API stores, for each idempotency key, the request it first saw and the response it sent: \`records\` maps keys to \`{ payload, response }\`. A buggy client then reuses key \`'k1'\` for a DIFFERENT charge. Export \`checkIdempotency(records, key, payload)\` that decides what to do BEFORE any work runs:
        - \`key\` \`null\`/\`undefined\`, or not in \`records\` → \`{ action: 'execute' }\`.
        - Known key whose stored payload is the same request (compare with \`JSON.stringify\`, since a real retry resends the identical body) → \`{ action: 'replay', response: <stored response> }\`.
        - Known key with a different payload → \`{ action: 'reject', status: 422, body: { error: { code: 'IDEMPOTENCY_KEY_REUSED', message: 'idempotency key was used with a different request' } } }\`.
      `,
      fn: 'checkIdempotency',
      cases: [
        {
          args: [{ k1: { payload: { amount: 500 }, response: { status: 201, body: { id: 'ch_1' } } } }, 'k1', { amount: 500 }],
          expect: { action: 'replay', response: { status: 201, body: { id: 'ch_1' } } },
        },
        {
          args: [{ k1: { payload: { amount: 500 }, response: { status: 201, body: { id: 'ch_1' } } } }, 'k1', { amount: 9000 }],
          expect: { action: 'reject', status: 422, body: { error: { code: 'IDEMPOTENCY_KEY_REUSED', message: 'idempotency key was used with a different request' } } },
        },
        {
          args: [{ k1: { payload: { amount: 500 }, response: { status: 201, body: { id: 'ch_1' } } } }, 'k2', { amount: 500 }],
          expect: { action: 'execute' },
        },
        { args: [{}, null, { amount: 1 }], expect: { action: 'execute' } },
        {
          args: [{ k3: { payload: { amount: 50, currency: 'usd' }, response: { status: 402, body: { error: { code: 'CARD_DECLINED' } } } } }, 'k3', { amount: 50, currency: 'usd' }],
          expect: { action: 'replay', response: { status: 402, body: { error: { code: 'CARD_DECLINED' } } } },
        },
      ],
      difficulty: 2,
      skills: ['idempotency'],
      reviewOf: 'api-design/evolution-robustness/idempotency-etags/idempotent-create',
      starter: 'export function checkIdempotency(records, key, payload) {\n  // your code here\n}\n',
      solution: code`
        export function checkIdempotency(records, key, payload) {
          if (key === null || key === undefined || !(key in records)) return { action: 'execute' };
          const stored = records[key];
          if (JSON.stringify(stored.payload) === JSON.stringify(payload)) {
            return { action: 'replay', response: stored.response };
          }
          return {
            action: 'reject',
            status: 422,
            body: { error: { code: 'IDEMPOTENCY_KEY_REUSED', message: 'idempotency key was used with a different request' } },
          };
        }
      `,
      hints: [
        'No key, or a key never seen, means the request has not run yet: execute it.',
        'For a known key, compare JSON.stringify(stored.payload) with JSON.stringify(payload).',
        'Replay returns whatever was stored, even an error response like a 402. The original outcome is the permanent answer.',
      ],
      explanation:
        'An idempotency key promises "this is the same request as before". When the body differs, replaying the old response would tell the client its NEW charge succeeded when it never ran, and executing it would break the promise that the key runs at most once. Rejecting with a distinct, stable error code is the only honest answer, and it is how Stripe-style APIs behave. Replaying stored failures (the 402) matters for the same reason: a retry must not turn a declined charge into a second attempt.',
    }),
    codeEx({
      slug: 'idempotent-create',
      title: 'Challenge: idempotent creation',
      prompt: code`
        Export \`idempotentCreate(state, key, payload)\` where \`state\` is \`{ records, items }\` (\`records\` maps idempotency keys to stored responses; \`items\` is the created-resources array). Rules:
        - \`key\` known in \`records\` → replay: \`{ state, status, body, replayed: true }\` from the stored response; NO new item.
        - \`key\` is a new string → create item \`{ id: items.length + 1, ...payload }\`, record \`{ status: 201, body: item }\` under the key → \`{ state, status: 201, body: item, replayed: false }\`.
        - \`key\` \`null\`/\`undefined\` → always create (nothing recorded).

        Never mutate the input state; return fresh \`records\`/\`items\` structures.
      `,
      difficulty: 3,
      skills: ['idempotency'],
      starter: 'export function idempotentCreate(state, key, payload) {\n  // your code here\n}\n',
      solution: code`
        export function idempotentCreate(state, key, payload) {
          const hasKey = key !== null && key !== undefined;
          if (hasKey && key in state.records) {
            const stored = state.records[key];
            return {
              state: { records: { ...state.records }, items: [...state.items] },
              status: stored.status,
              body: stored.body,
              replayed: true,
            };
          }
          const item = { id: state.items.length + 1, ...payload };
          const response = { status: 201, body: item };
          const records = hasKey ? { ...state.records, [key]: response } : { ...state.records };
          return {
            state: { records, items: [...state.items, item] },
            status: 201,
            body: item,
            replayed: false,
          };
        }
      `,
      tests: [
        {
          name: 'first request creates item 1',
          code: "assert.equal(typeof mod.idempotentCreate, 'function', 'export idempotentCreate'); const s0 = { records: {}, items: [] }; const r1 = mod.idempotentCreate(s0, 'key-a', { name: 'Ada' }); assert.equal(r1.status, 201); assert.deepStrictEqual(r1.body, { id: 1, name: 'Ada' }); assert.equal(r1.replayed, false); assert.equal(r1.state.items.length, 1);",
        },
        {
          name: 'retry with the same key replays — no duplicate item',
          code: "const s0 = { records: {}, items: [] }; const r1 = mod.idempotentCreate(s0, 'key-a', { name: 'Ada' }); const r2 = mod.idempotentCreate(r1.state, 'key-a', { name: 'Ada' }); assert.equal(r2.replayed, true); assert.deepStrictEqual(r2.body, { id: 1, name: 'Ada' }); assert.equal(r2.state.items.length, 1, 'replay must not create a second item');",
        },
        {
          name: 'a different key creates item 2',
          code: "const s0 = { records: {}, items: [] }; const r1 = mod.idempotentCreate(s0, 'key-a', { name: 'Ada' }); const r3 = mod.idempotentCreate(r1.state, 'key-b', { name: 'Grace' }); assert.equal(r3.replayed, false); assert.deepStrictEqual(r3.body, { id: 2, name: 'Grace' }); assert.equal(r3.state.items.length, 2);",
        },
        {
          name: 'null key always creates and records nothing',
          code: "const s0 = { records: {}, items: [] }; const a = mod.idempotentCreate(s0, null, { name: 'X' }); const b = mod.idempotentCreate(a.state, null, { name: 'X' }); assert.deepStrictEqual(b.body, { id: 2, name: 'X' }); assert.deepStrictEqual(b.state.records, {}, 'no keys recorded');",
        },
        {
          name: 'input state is never mutated',
          code: "const s0 = { records: {}, items: [] }; mod.idempotentCreate(s0, 'k', { name: 'Y' }); assert.deepStrictEqual(s0, { records: {}, items: [] });",
        },
      ],
      hints: [
        'Three branches: replay (known key), keyed create, unkeyed create — the two creates share everything but the records entry.',
        'The new id is items.length + 1, computed BEFORE appending.',
        'Copy records AND items on every path; tests check the original state object stayed pristine.',
      ],
      explanation:
        'This composes the step function with actual resource creation, and the tests tell the whole idempotency story: a retried POST yields the SAME item id with no duplicate row (test 2), different keys are different operations (test 3), and clients that opt out of keys get classic at-least-once behavior with duplicates as the documented cost (test 4). Keeping it a pure `(state, request) → (state2, response)` transition is not just for testing — it is exactly how you would model the handler before wiring a real store underneath.',
    }),
  ]
);

// ---------- Lesson: rate-limiting ----------

const rateLimitingLesson = lesson(
  'rate-limiting',
  'Rate Limiting as Pure Steps',
  `
## The token bucket, with time injected

Every public API rate-limits, and the industry-standard algorithm is the **token bucket**: a bucket holds up to \`capacity\` tokens; each request costs one; tokens drip back at \`refillPerSec\`. Bursts up to the capacity are fine (that is the feature — real traffic is bursty), but the long-run rate cannot exceed the refill rate.

The honest way to implement it is as a **pure step function with time injected as a parameter** — never \`Date.now()\` inside:

\`\`\`js
function bucketStep(state, now, config) {        // state: { tokens, lastRefill }
  const elapsed = Math.max(0, now - state.lastRefill);
  let tokens = Math.min(
    config.capacity,
    state.tokens + (elapsed / 1000) * config.refillPerSec
  );
  if (tokens >= 1) return { state: { tokens: tokens - 1, lastRefill: now }, allowed: true };
  return { state: { tokens, lastRefill: now }, allowed: false };
}
\`\`\`

Line by line: \`elapsed\` is how long since we last accounted for refill (clamped so a clock oddity cannot go negative). The refill credit is \`elapsed/1000 * refillPerSec\` — tokens accrue continuously, as a float, not in one-per-second lumps. \`Math.min\` caps at capacity: an idle hour does not bank an hour of tokens, which is precisely what bounds the burst. Then the decision: at least one token → spend it and allow; otherwise deny, keeping the fractional refill that accrued (0.5 tokens now is half a token toward the next request).

Why inject \`now\`? Because \`Date.now()\` inside would make the function untestable and this course's grader nondeterministic — and the production version wants injected time anyway (for clock control in tests and simulated time in replay/debugging). Determinism is a design feature, not a test hack.

### Common mistakes

- Forgetting the capacity cap — idle clients accumulate unbounded burst.
- Truncating tokens to integers — the 0.5-token remainder IS the schedule for the next allow.
- Resetting \`lastRefill\` only on allowed requests — refill accounting must advance on every step.
`,
  [
    quiz({
      slug: 'quiz-inject-now',
      prompt: 'Why does `bucketStep(state, now, config)` take `now` as a parameter instead of calling `Date.now()` inside?',
      options: [
        'Date.now() is too slow for hot paths',
        'Injected time makes the function pure and deterministic: tests can replay exact timelines, and the same inputs always give the same verdict',
        'Date.now() is unavailable inside functions',
        'It saves memory',
      ],
      answer: 1,
      skills: ['rate-limiting'],
      explanation:
        "With time as a parameter, 'two requests 250ms apart against a drained bucket' is a test you can write with literal numbers and run a million times identically. With Date.now() inside, the same test is a race against the wall clock. The production caller passes real time; tests pass scripted time — the logic cannot tell the difference, which is the definition of testable.",
    }),
    quiz({
      slug: 'quiz-bucket-vs-window',
      prompt: 'Token bucket versus fixed window (a counter reset every minute) — what behavioral difference matters?',
      options: [
        'They are equivalent',
        'A bucket allows controlled BURSTS up to capacity and refills smoothly; a fixed window allows up to 2x the limit across a boundary (end of one window + start of the next) and resets in cliffs',
        'Fixed windows are more accurate',
        'Buckets require a database; windows do not',
      ],
      answer: 1,
      skills: ['rate-limiting'],
      explanation:
        'The fixed window’s wart is the boundary: 100 requests at 11:59:59 and 100 more at 12:00:01 are both "within limit" — 200 in two seconds. The bucket has no boundaries: capacity bounds any instantaneous burst and the refill rate bounds the sustained average, smoothly. Fixed windows survive in practice because they are trivially cheap; buckets are what you reach for when the smoothness matters.',
    }),
    outputEx({
      slug: 'output-refill-math',
      code: code`
        const config = { capacity: 5, refillPerSec: 2 };
        const tokens = 0;
        const lastRefill = 1000;
        const now = 2500;
        const refilled = Math.min(config.capacity, tokens + ((now - lastRefill) / 1000) * config.refillPerSec);
        console.log(refilled);
        console.log(refilled >= 1);
      `,
      skills: ['rate-limiting'],
      hints: ['1500ms at 2 tokens/sec.'],
      explanation:
        '1500 elapsed milliseconds is 1.5 seconds; at 2 tokens per second that refills 3 tokens — under the capacity of 5, so the cap does not bite. With 3 ≥ 1 the next request would be allowed. The continuous formula is why the bucket has no reset cliffs: credit accrues every millisecond.',
    }),
    fnEx({
      slug: 'refill-tokens',
      title: 'The refill formula',
      prompt:
        'Export `refillTokens(tokens, lastRefillMs, nowMs, config)` with `config = { capacity, refillPerSec }`: add `(elapsed/1000) * refillPerSec` tokens (elapsed clamped to ≥ 0), capped at `capacity`.',
      fn: 'refillTokens',
      cases: [
        { args: [0, 0, 1500, { capacity: 5, refillPerSec: 2 }], expect: 3 },
        { args: [4, 0, 2000, { capacity: 5, refillPerSec: 2 }], expect: 5 },
        { args: [2, 1000, 1000, { capacity: 5, refillPerSec: 2 }], expect: 2 },
        { args: [1, 0, 250, { capacity: 5, refillPerSec: 4 }], expect: 2 },
        { args: [3, 2000, 1000, { capacity: 5, refillPerSec: 2 }], expect: 3 },
      ],
      difficulty: 2,
      skills: ['rate-limiting'],
      starter: 'export function refillTokens(tokens, lastRefillMs, nowMs, config) {\n  // your code here\n}\n',
      solution: code`
        export function refillTokens(tokens, lastRefillMs, nowMs, config) {
          const elapsed = Math.max(0, nowMs - lastRefillMs);
          return Math.min(config.capacity, tokens + (elapsed / 1000) * config.refillPerSec);
        }
      `,
      hints: ['elapsed/1000 converts ms to seconds; multiply by the per-second rate.', 'Two clamps: elapsed at 0 from below, tokens at capacity from above.'],
      explanation:
        'The two clamps carry the safety properties: `Math.max(0, ...)` means a backwards clock step (NTP correction, clock skew between servers) costs tokens at worst, never mints them; `Math.min(capacity, ...)` is the burst bound — without it, a client idle overnight would bank tens of thousands of tokens and the "limit" would be fiction. The last test case exercises the backwards-clock clamp.',
    }),
    fnEx({
      slug: 'bucket-step',
      title: 'One bucket step',
      prompt: code`
        Export \`bucketStep(state, now, config)\` — the full transition from the lesson. \`state\` is \`{ tokens, lastRefill }\`, \`config\` is \`{ capacity, refillPerSec }\`:
        1. Refill (clamped elapsed, capped at capacity).
        2. If at least 1 token: spend one → \`{ state: { tokens: <after spend>, lastRefill: now }, allowed: true }\`.
        3. Otherwise → \`{ state: { tokens: <refilled>, lastRefill: now }, allowed: false }\` — fractional refill is KEPT, and lastRefill advances on BOTH paths.
      `,
      fn: 'bucketStep',
      cases: [
        {
          args: [{ tokens: 2, lastRefill: 0 }, 0, { capacity: 2, refillPerSec: 2 }],
          expect: { state: { tokens: 1, lastRefill: 0 }, allowed: true },
        },
        {
          args: [{ tokens: 0, lastRefill: 0 }, 250, { capacity: 2, refillPerSec: 2 }],
          expect: { state: { tokens: 0.5, lastRefill: 250 }, allowed: false },
        },
        {
          args: [{ tokens: 0.5, lastRefill: 250 }, 500, { capacity: 2, refillPerSec: 2 }],
          expect: { state: { tokens: 0, lastRefill: 500 }, allowed: true },
        },
        {
          args: [{ tokens: 2, lastRefill: 0 }, 60000, { capacity: 2, refillPerSec: 2 }],
          expect: { state: { tokens: 1, lastRefill: 60000 }, allowed: true },
        },
      ],
      difficulty: 2,
      skills: ['rate-limiting', 'reducers'],
      starter: 'export function bucketStep(state, now, config) {\n  // your code here\n}\n',
      solution: code`
        export function bucketStep(state, now, config) {
          const elapsed = Math.max(0, now - state.lastRefill);
          const tokens = Math.min(config.capacity, state.tokens + (elapsed / 1000) * config.refillPerSec);
          if (tokens >= 1) {
            return { state: { tokens: tokens - 1, lastRefill: now }, allowed: true };
          }
          return { state: { tokens, lastRefill: now }, allowed: false };
        }
      `,
      hints: [
        'Refill first, then decide. The threshold is tokens >= 1.',
        'Denied requests still keep their fractional refill and still advance lastRefill.',
        'The fourth case: a long idle refills to capacity (the cap), never beyond.',
      ],
      explanation:
        'The middle two cases trace the fractional dance that makes the bucket smooth: a denied request at t=250 banks 0.5 tokens; by t=500 another 0.5 accrues, crossing the threshold — allow, spend, back to 0. Truncating to integers would stretch that to a full second. Advancing `lastRefill` on the deny path is equally crucial: skip it and the same elapsed time gets re-credited on the next call, slowly minting free tokens.',
    }),
    fnEx({
      slug: 'fixed-window-step',
      title: 'Fixed-window counter',
      prompt: code`
        Export \`fixedWindowStep(state, now, config)\` for the simpler algorithm. \`state\` is \`{ windowStart, count }\`, \`config\` is \`{ windowMs, limit }\`:
        - If \`now - windowStart >= windowMs\`, a new window begins: \`windowStart = now\`, \`count = 0\`.
        - Then: \`count < limit\` → allowed, count increments; else denied, state unchanged (beyond any window roll).
        - Return \`{ state, allowed }\`.
      `,
      fn: 'fixedWindowStep',
      cases: [
        {
          args: [{ windowStart: 0, count: 0 }, 100, { windowMs: 1000, limit: 2 }],
          expect: { state: { windowStart: 0, count: 1 }, allowed: true },
        },
        {
          args: [{ windowStart: 0, count: 2 }, 900, { windowMs: 1000, limit: 2 }],
          expect: { state: { windowStart: 0, count: 2 }, allowed: false },
        },
        {
          args: [{ windowStart: 0, count: 2 }, 1000, { windowMs: 1000, limit: 2 }],
          expect: { state: { windowStart: 1000, count: 1 }, allowed: true },
        },
      ],
      difficulty: 2,
      skills: ['rate-limiting', 'reducers'],
      starter: 'export function fixedWindowStep(state, now, config) {\n  // your code here\n}\n',
      solution: code`
        export function fixedWindowStep(state, now, config) {
          let { windowStart, count } = state;
          if (now - windowStart >= config.windowMs) {
            windowStart = now;
            count = 0;
          }
          if (count < config.limit) {
            return { state: { windowStart, count: count + 1 }, allowed: true };
          }
          return { state: { windowStart, count }, allowed: false };
        }
      `,
      hints: ['Roll the window first, then check the counter.', 'The roll resets count to 0 BEFORE the increment decision.'],
      explanation:
        'Same pure-step shape, simpler bookkeeping — which is why fixed windows are everywhere despite the boundary wart (the third case shows the hard reset: a full window at t=999 is forgiven entirely at t=1000). When you later meet sliding-window and bucket limiters in API gateway docs, they are all this same `(state, now, config) → (state2, allowed)` transition with different state.',
    }),
    fnEx({
      slug: 'retry-after-ms',
      title: 'Compute Retry-After',
      prompt:
        'Export `retryAfterMs(tokens, refillPerSec)` — how long until the NEXT token exists: `0` when `tokens >= 1`, else `Math.ceil((1 - tokens) * 1000 / refillPerSec)` milliseconds.',
      fn: 'retryAfterMs',
      cases: [
        { args: [1.5, 2], expect: 0 },
        { args: [0.5, 2], expect: 250 },
        { args: [0, 2], expect: 500 },
        { args: [0, 4], expect: 250 },
        { args: [0.75, 1], expect: 250 },
      ],
      difficulty: 2,
      skills: ['rate-limiting'],
      starter: 'export function retryAfterMs(tokens, refillPerSec) {\n  // your code here\n}\n',
      solution: code`
        export function retryAfterMs(tokens, refillPerSec) {
          if (tokens >= 1) return 0;
          return Math.ceil(((1 - tokens) * 1000) / refillPerSec);
        }
      `,
      hints: ['The deficit is (1 - tokens); divide by the per-ms refill rate.', 'Math.ceil — advertising a slightly-too-early retry would guarantee another 429.'],
      explanation:
        'This number is what turns a 429 from a door slam into a schedule: sent as the `Retry-After` header, it tells a well-behaved client exactly when a retry will succeed — which the retry planner from module 4 then obeys over its own backoff guess. `Math.ceil` rounds pessimistically because an optimistic rounding would invite a retry a few ms before the token exists, burning a round trip on a second 429.',
    }),
    fnEx({
      slug: 'rate-headers',
      title: 'Rate-limit headers',
      prompt:
        "Export `rateHeaders(state, config)` building the standard response headers: `{ 'x-ratelimit-limit': config.capacity, 'x-ratelimit-remaining': Math.floor(state.tokens) }`.",
      fn: 'rateHeaders',
      cases: [
        { args: [{ tokens: 3.7, lastRefill: 0 }, { capacity: 5, refillPerSec: 2 }], expect: { 'x-ratelimit-limit': 5, 'x-ratelimit-remaining': 3 } },
        { args: [{ tokens: 0.9, lastRefill: 0 }, { capacity: 5, refillPerSec: 2 }], expect: { 'x-ratelimit-limit': 5, 'x-ratelimit-remaining': 0 } },
        { args: [{ tokens: 10, lastRefill: 5 }, { capacity: 10, refillPerSec: 1 }], expect: { 'x-ratelimit-limit': 10, 'x-ratelimit-remaining': 10 }, label: 'full bucket with another capacity' },
      ],
      difficulty: 2,
      skills: ['rate-limiting'],
      starter: 'export function rateHeaders(state, config) {\n  // your code here\n}\n',
      solution: code`
        export function rateHeaders(state, config) {
          return {
            'x-ratelimit-limit': config.capacity,
            'x-ratelimit-remaining': Math.floor(state.tokens),
          };
        }
      `,
      hints: ["The limit comes from config; the remaining count comes from state and must not promise a request you would refuse.", 'Floor the tokens — advertising 0.9 remaining as 1 would promise a request you will deny.'],
      explanation:
        'Publishing limit/remaining on every response lets clients self-throttle BEFORE hitting the wall — good clients watch remaining approach zero and slow down voluntarily. The floor is the honest rounding: 0.9 tokens cannot serve a request, so the header must say 0. These x-ratelimit headers are a de facto standard you will meet on GitHub, Stripe, and nearly every public API.',
    }),
    fnEx({
      slug: 'run-window',
      title: 'Replay a timeline through aligned windows',
      prompt: code`
        Production counters (a Redis key per minute, say) align windows to the clock: a request at time \`now\` belongs to the window starting at \`Math.floor(now / windowMs) * windowMs\`. Export \`runWindow(timestamps, config)\` that replays ascending timestamps (ms) through such a limiter, with \`config\` \`{ windowMs, limit }\`:
        - Start from \`{ windowStart: 0, count: 0 }\`.
        - For each request: compute its aligned window start. If it differs from the current \`windowStart\`, switch to it and reset \`count\` to 0.
        - Then \`count < limit\` → allowed (count increments); otherwise denied.
        - Return \`{ allowed, windowStart, count }\`: the per-request booleans and the final state.
      `,
      fn: 'runWindow',
      cases: [
        {
          args: [[0, 100, 200, 999, 1000, 1500], { windowMs: 1000, limit: 3 }],
          expect: { allowed: [true, true, true, false, true, true], windowStart: 1000, count: 2 },
        },
        {
          args: [[1500, 1600, 2100], { windowMs: 1000, limit: 1 }],
          expect: { allowed: [true, false, true], windowStart: 2000, count: 1 },
        },
        {
          args: [[0, 0, 0], { windowMs: 1000, limit: 2 }],
          expect: { allowed: [true, true, false], windowStart: 0, count: 2 },
        },
        {
          args: [[], { windowMs: 1000, limit: 2 }],
          expect: { allowed: [], windowStart: 0, count: 0 },
        },
        {
          args: [[59000, 59500, 60000, 60001, 125000], { windowMs: 60000, limit: 2 }],
          expect: { allowed: [true, true, true, true, true], windowStart: 120000, count: 1 },
        },
      ],
      difficulty: 2,
      skills: ['rate-limiting'],
      reviewOf: 'api-design/evolution-robustness/rate-limiting/run-bucket',
      starter: 'export function runWindow(timestamps, config) {\n  // your code here\n}\n',
      solution: code`
        export function runWindow(timestamps, config) {
          let windowStart = 0;
          let count = 0;
          const allowed = [];
          for (const now of timestamps) {
            const start = Math.floor(now / config.windowMs) * config.windowMs;
            if (start !== windowStart) {
              windowStart = start;
              count = 0;
            }
            if (count < config.limit) {
              count += 1;
              allowed.push(true);
            } else {
              allowed.push(false);
            }
          }
          return { allowed, windowStart, count };
        }
      `,
      hints: [
        'Keep windowStart and count as loop variables and push one boolean per timestamp.',
        'Math.floor(now / windowMs) * windowMs gives the aligned start; compare it with the current windowStart.',
        'In the second case, 2100 is only 600 ms after 1500, but it falls in a new aligned window, so it is allowed.',
      ],
      explanation:
        'Aligned windows are cheap to share across servers (every node computes the same key for the same minute), but the last case shows their known weakness: four requests land within about a second around the 60000 boundary even though the limit is 2 per minute, because the counter resets on the clock and not relative to the client. A token bucket smooths that out. Replaying a timeline through a pure loop is how you test either algorithm deterministically, without real clocks.',
    }),
    fnEx({
      slug: 'run-bucket',
      title: 'Challenge: replay a request timeline',
      prompt: code`
        Export \`runBucket(timestamps, config)\` replaying a whole timeline: starting from a FULL bucket (\`tokens: capacity\`, \`lastRefill: 0\`), feed each timestamp (ascending, in ms) through the bucket-step transition. Return \`{ allowed, tokens }\`: the array of per-request booleans and the final token count.
      `,
      fn: 'runBucket',
      cases: [
        {
          args: [[0, 0, 0, 500, 1000], { capacity: 2, refillPerSec: 2 }],
          expect: { allowed: [true, true, false, true, true], tokens: 0 },
        },
        {
          args: [[0, 250, 1250], { capacity: 1, refillPerSec: 1 }],
          expect: { allowed: [true, false, true], tokens: 0 },
        },
        {
          args: [[0, 0, 0, 0, 3000], { capacity: 3, refillPerSec: 1 }],
          expect: { allowed: [true, true, true, false, true], tokens: 2 },
        },
        {
          args: [[], { capacity: 2, refillPerSec: 2 }],
          expect: { allowed: [], tokens: 2 },
        },
      ],
      difficulty: 3,
      skills: ['rate-limiting'],
      starter: 'export function runBucket(timestamps, config) {\n  // start from { tokens: config.capacity, lastRefill: 0 } and step through\n}\n',
      solution: code`
        function bucketStep(state, now, config) {
          const elapsed = Math.max(0, now - state.lastRefill);
          const tokens = Math.min(config.capacity, state.tokens + (elapsed / 1000) * config.refillPerSec);
          if (tokens >= 1) {
            return { state: { tokens: tokens - 1, lastRefill: now }, allowed: true };
          }
          return { state: { tokens, lastRefill: now }, allowed: false };
        }
        export function runBucket(timestamps, config) {
          let state = { tokens: config.capacity, lastRefill: 0 };
          const allowed = [];
          for (const now of timestamps) {
            const result = bucketStep(state, now, config);
            state = result.state;
            allowed.push(result.allowed);
          }
          return { allowed, tokens: state.tokens };
        }
      `,
      hints: [
        'A reduce in spirit: thread the state through bucketStep for each timestamp, collecting the booleans.',
        'Trace case 1 by hand: burst of 2 allowed, third denied, then the 500ms and 1000ms gaps each refill exactly one token.',
        'Case 3: the long 3s idle refills 3 tokens but the request spends one — final tokens is 2, not 3.',
      ],
      explanation:
        'Replaying a scripted timeline is the entire payoff of the pure-step design: the test IS a simulation, with every clock value chosen by hand and every verdict predictable. Trace the first case — burst drains the capacity (allow, allow, deny), then each 500ms gap at 2 tokens/sec mints exactly one token, so each later request arrives to exactly one token and spends it. Production rate limiters are verified with exactly these replay tests, because "two requests 250ms apart" must behave identically every run.',
    }),
  ]
);

export default module_('evolution-robustness', 'Evolution & Robustness', [
  versioningMigrationLesson,
  idempotencyEtagsLesson,
  rateLimitingLesson,
  systemsView,
]);
