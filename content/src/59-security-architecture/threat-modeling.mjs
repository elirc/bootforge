import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, fromSrc, casesFrom } from './_sec.mjs';

const M = 'threat-modeling';

// ---------- shared data-flow diagrams (plain JSON) ----------

// A document-sharing SaaS: browser and a partner integration come in through a gateway.
const DOCS_DFD = {
  zones: { internet: 0, edge: 1, app: 2, data: 3 },
  elements: [
    { id: 'browser', type: 'external', zone: 'internet' },
    { id: 'partner', type: 'external', zone: 'internet' },
    { id: 'gateway', type: 'process', zone: 'edge' },
    { id: 'api', type: 'process', zone: 'app' },
    { id: 'worker', type: 'process', zone: 'app' },
    { id: 'docs-db', type: 'store', zone: 'data', sensitivity: 5 },
    { id: 'blobs', type: 'store', zone: 'data', sensitivity: 3 },
    { id: 'audit', type: 'store', zone: 'data', sensitivity: 2 },
  ],
  flows: [
    { id: 'f1', from: 'browser', to: 'gateway', data: ['credentials', 'doc'], controls: ['tls'] },
    { id: 'f2', from: 'partner', to: 'gateway', data: ['doc'], controls: ['tls', 'authn'] },
    { id: 'f3', from: 'gateway', to: 'api', data: ['doc', 'email'], controls: ['tls', 'authn', 'validation'] },
    { id: 'f4', from: 'api', to: 'docs-db', data: ['doc', 'email'], controls: ['tls'] },
    { id: 'f5', from: 'api', to: 'worker', data: ['doc'], controls: [] },
    { id: 'f6', from: 'worker', to: 'blobs', data: ['doc'], controls: ['tls', 'authn', 'authz', 'validation'] },
    { id: 'f7', from: 'api', to: 'audit', data: ['email'], controls: ['tls', 'authn'] },
    { id: 'f8', from: 'worker', to: 'partner', data: ['doc', 'email'], controls: ['tls'] },
    { id: 'f9', from: 'docs-db', to: 'api', data: ['doc', 'email'], controls: [] },
    { id: 'f10', from: 'worker', to: 'api', data: ['status'], controls: [] },
  ],
};

// A smaller checkout design with a presigned upload straight into object storage.
const SHOP_DFD = {
  zones: { internet: 0, app: 1, data: 2 },
  elements: [
    { id: 'shopper', type: 'external', zone: 'internet' },
    { id: 'webhook-src', type: 'external', zone: 'internet' },
    { id: 'web', type: 'process', zone: 'app' },
    { id: 'ingest', type: 'process', zone: 'app' },
    { id: 'orders-db', type: 'store', zone: 'data', sensitivity: 4 },
    { id: 'uploads', type: 'store', zone: 'data', sensitivity: 2 },
    { id: 'events', type: 'store', zone: 'data' },
  ],
  flows: [
    { id: 'a', from: 'shopper', to: 'web', data: ['card-token', 'email'], controls: ['tls', 'authn', 'validation'] },
    { id: 'b', from: 'shopper', to: 'uploads', data: ['photo'], controls: ['tls', 'authz'] },
    { id: 'c', from: 'web', to: 'orders-db', data: ['email'], controls: ['tls', 'authn', 'authz', 'validation'] },
    { id: 'd', from: 'webhook-src', to: 'ingest', data: ['payment-status'], controls: ['tls', 'validation'] },
    { id: 'e', from: 'ingest', to: 'events', data: ['payment-status'], controls: ['tls'] },
    { id: 'g', from: 'web', to: 'shopper', data: ['email'], controls: ['tls'] },
  ],
};

// ---------- Lesson 1: trust boundaries ----------

const CROSS_SRC = code`
  export function boundaryCrossings(dfd) {
    const zoneOf = new Map(dfd.elements.map((e) => [e.id, e.zone]));
    const out = [];
    for (const f of dfd.flows) {
      const from = zoneOf.get(f.from);
      const to = zoneOf.get(f.to);
      if (from !== to) out.push({ id: f.id, from, to });
    }
    return out;
  }
`;
const crossRef = fromSrc(CROSS_SRC, 'boundaryCrossings');

const UNPROT_SRC = code`
  export function unprotectedFlows(dfd) {
    const el = new Map(dfd.elements.map((e) => [e.id, e]));
    const out = [];
    for (const f of dfd.flows) {
      const a = el.get(f.from);
      const b = el.get(f.to);
      const ta = dfd.zones[a.zone];
      const tb = dfd.zones[b.zone];
      if (ta === tb) continue;
      const need = new Set(['tls']);
      if (tb > ta) { need.add('authn'); need.add('validation'); }
      if (b.type === 'store') need.add('authz');
      const missing = ['authn', 'authz', 'validation', 'tls'].filter((c) => need.has(c) && !f.controls.includes(c));
      if (missing.length) out.push({ id: f.id, missing });
    }
    return out;
  }
`;
const unprotRef = fromSrc(UNPROT_SRC, 'unprotectedFlows');

const WHERE_SRC = code`
  export function whereDataGoes(dfd, data) {
    const byId = new Map(dfd.elements.map((e) => [e.id, e]));
    const receivers = new Set();
    for (const f of dfd.flows) if (f.data.includes(data)) receivers.add(f.to);
    const elements = [...receivers].sort();
    const zones = [...new Set(elements.map((id) => byId.get(id).zone))].sort();
    const leaves = elements.some((id) => byId.get(id).type === 'external');
    return { elements, zones, leaves };
  }
`;
const whereRef = fromSrc(WHERE_SRC, 'whereDataGoes');

const SURFACE_SRC = code`
  export function attackSurface(dfd) {
    const byId = new Map(dfd.elements.map((e) => [e.id, e]));
    const out = [];
    for (const entry of dfd.flows) {
      if (byId.get(entry.from).type !== 'external') continue;
      const seen = new Set();
      const stores = new Set();
      const stack = [entry.to];
      while (stack.length) {
        const id = stack.pop();
        if (seen.has(id)) continue;
        seen.add(id);
        const el = byId.get(id);
        if (el.type === 'external') continue;
        if (el.type === 'store') { stores.add(id); continue; }
        for (const f of dfd.flows) if (f.from === id) stack.push(f.to);
      }
      const reaches = [...stores].sort();
      let score = reaches.reduce((s, id) => s + (byId.get(id).sensitivity ?? 1), 0);
      if (!entry.controls.includes('authn')) score *= 2;
      out.push({ entry: entry.id, reaches, score });
    }
    return out.sort((a, b) => b.score - a.score || (a.entry < b.entry ? -1 : 1));
  }
`;
const surfaceRef = fromSrc(SURFACE_SRC, 'attackSurface');

const trustBoundaries = lesson('trust-boundaries', 'Trust boundaries and data-flow diagrams', `
## "How would you secure this?"

That catch-all question arrives in most design rounds, usually after the high-level diagram is on the board. A list of buzzwords ("HTTPS, a WAF, encrypt everything") is the weak answer. The strong answer reuses the diagram you already drew and turns it into a **data-flow diagram (DFD)** in about two minutes:

- **External entities**: things you do not control (browsers, partner systems, webhook senders).
- **Processes**: code you run (gateway, API, workers).
- **Data stores**: databases, object storage, queues, logs.
- **Data flows**: the arrows, each labeled with what data it carries.
- **Trust boundaries**: lines where the level of trust changes (internet to edge, edge to app network, app to data tier, your system to a third party).

Then one rule does most of the work: **every arrow that crosses a trust boundary must answer four questions**. Who is calling (authentication)? May they do this to this resource (authorization)? Is the input checked (validation)? Is it protected in transit (encryption, usually TLS)? Inbound arrows into a more trusted zone need all four; arrows into a data store need authorization even from "inside", because a compromised worker should not be able to read every table.

> **How this comes up in the interview**
> - "How would you secure this?" Draw the boundaries on your existing diagram, then walk the crossing arrows.
> - "Where is your sensitive data?" Name the assets (stores with PII, documents, credentials) and which arrows carry them.
> - "What is exposed to the internet?" The entry points, ranked by what they can reach.

### Worked example: find the crossing arrows

\`\`\`js
function boundaryCrossings(dfd) {
  const zoneOf = new Map(dfd.elements.map((e) => [e.id, e.zone]));  // element -> zone
  const out = [];
  for (const f of dfd.flows) {
    const from = zoneOf.get(f.from);                                 // zone at each end
    const to = zoneOf.get(f.to);
    if (from !== to) out.push({ id: f.id, from, to });               // crossing!
  }
  return out;
}
\`\`\`

Line by line: build a lookup from element id to its zone, then for each flow compare the zones at its two ends. Different zones means the arrow crosses a boundary, so it is on the list you will walk with the four questions. In the document-sharing design used in this lesson, the browser-to-gateway arrow (internet to edge) and the API-to-database arrow (app to data) both cross; the API-to-worker arrow stays inside the app zone.

The code drills here are **toy analyzers over a JSON diagram**. Real threat modeling happens on a whiteboard or in a tool; the point of coding it is to make the rules precise enough that you can apply them quickly and consistently out loud.

### Common mistakes

- Answering with a list of technologies instead of walking the diagram you already drew.
- Treating the internal network as trusted: "it's behind the VPC" is not authorization.
- Forgetting outbound arrows to third parties: data you send to a partner leaves your control.
- Ignoring stores that are only written by internal workers. Audit logs and search indexes often hold the same PII as the main database.
`, [
  quiz({
    slug: 'quiz-first-move',
    prompt: 'Interviewer: "How would you secure this?" You have a high-level diagram on the board. What is the strongest first move?',
    options: [
      'Mark the trust boundaries on the diagram and walk each arrow that crosses one',
      'List the OWASP Top 10 and say the design would address each item',
      'Say every service uses HTTPS and the edge has a web application firewall',
      'Propose a service mesh with mutual TLS between every pod, then design the rest',
    ],
    answer: 0,
    hints: ['Reuse what is already on the board.'],
    explanation: 'Walking the crossing arrows grounds the answer in this design and finds the real gaps. The OWASP list and "HTTPS plus WAF" are generic, and starting with a service mesh is an expensive mechanism chosen before you know which arrows need it.',
    skills: ['threat-modeling'],
  }),
  flashcard({
    slug: 'card-four-questions',
    front: 'What four questions must every arrow that crosses a trust boundary answer?',
    back: '**Authentication** (who is calling), **authorization** (may they do this to this resource), **validation** (is the input checked), and **encryption in transit** (usually TLS).',
    explanation: 'Inbound arrows into a more trusted zone need all four; any arrow into a data store also needs authorization.',
  }),
  stepsEx({
    slug: 'worked-file-sharing-dfd',
    title: 'Turning a diagram into a threat model',
    prompt: 'Your design for a file-sharing app: browser -> gateway -> API -> Postgres; the API enqueues jobs for a worker; the worker writes thumbnails to object storage and posts events to customer webhooks. Interviewer: "How would you secure this?"',
    steps: [
      { text: 'Say the plan out loud: "Let me mark trust boundaries on this diagram, then check the arrows that cross them." Draw lines between the internet and the gateway, the gateway and the app network, the app network and the data tier, and your system and customer webhooks.',
        question: 'Which arrow crosses the most important boundary first?', options: ['Browser to gateway: untrusted internet traffic entering the system', 'API to worker: both inside the app network, so this is the risky boundary', 'Worker to its own local disk'], answer: 0 },
      { text: 'Browser to gateway is the main entry point. It needs TLS, authentication (session or token), request validation, and rate limits. The gateway authenticates; resource-level authorization still happens in the API, which knows who owns each file.',
        question: 'The API writes to Postgres over the internal network. Which control is most often forgotten there?', options: ['Authorization: the API should use a database role limited to the tables it needs', 'Nothing: the internal network is trusted, and every caller there is already authenticated', 'A CAPTCHA'], answer: 0 },
      { text: 'Inside the network you still want least privilege: the API connects with its own database role, the worker gets a different role that cannot read user tables, and both use TLS. A compromised worker then cannot dump every user.',
        question: 'What about the worker posting to customer webhooks?', options: ['It is an outbound crossing to an untrusted target: validate the URL and sign the payload', 'It is internal, so no checks are needed beyond the network firewall that already blocks outsiders', 'Webhooks should be disabled'], answer: 0 },
      { text: 'Outbound to customer URLs is its own risk: the URL is user-supplied (a server-side request forgery risk, covered in the abuse module), and the receiver needs to verify the payload came from you (a signature, covered in Third-Party API Integration). Close with the assets: "The sensitive stores are Postgres (user data and sharing permissions) and object storage (the files). Next I would prioritize threats against those two."' },
    ],
    hints: ['Boundaries first, then the four questions per crossing arrow, then assets.'],
    explanation: 'The answer reuses the design, finds concrete gaps (least privilege on internal arrows, the outbound webhook risk), and ends by naming the assets so the next step, prioritizing threats, has a target.',
    skills: ['threat-modeling', 'system-design'],
  }),
  fnEx({
    slug: 'boundary-crossings',
    title: 'Find the crossing arrows',
    prompt: 'Export `boundaryCrossings(dfd)`. A diagram is `{ zones, elements, flows }`: each element is `{ id, type, zone }` and each flow is `{ id, from, to, data, controls }`. Return `[{ id, from, to }]` for every flow whose two ends are in **different zones**, where `from` and `to` are the zone names. Keep input order.',
    fn: 'boundaryCrossings',
    cases: casesFrom(crossRef, [[DOCS_DFD], [SHOP_DFD], [{ zones: { a: 0 }, elements: [{ id: 'x', type: 'process', zone: 'a' }, { id: 'y', type: 'store', zone: 'a' }], flows: [{ id: 'f', from: 'x', to: 'y', data: [], controls: [] }] }]]),
    starter: S('boundaryCrossings(dfd)'),
    solution: CROSS_SRC,
    hints: ['Build a map from element id to zone first.', 'Compare the zone at each end of every flow.'],
    explanation: 'The crossing list is the agenda for the rest of the security discussion. In the document-sharing diagram, eight of ten flows cross a boundary; the two that stay inside the app zone (API to worker and back) are where a "trusted network" assumption would hide.',
    skills: ['threat-modeling'],
  }),
  fnEx({
    slug: 'unprotected-flows',
    title: 'Which crossing arrows lack controls?',
    prompt: 'Export `unprotectedFlows(dfd)`. `dfd.zones` maps zone names to trust levels (higher is more trusted). For each flow whose ends are in different zones, the required controls are:\n\n' +
      '- always `\'tls\'`;\n- `\'authn\'` and `\'validation\'` when the flow goes **into a more trusted zone** (trust of `to` greater than trust of `from`);\n- `\'authz\'` when the destination element has `type: \'store\'`.\n\n' +
      'Return `[{ id, missing }]` for crossing flows missing at least one required control, in input order, with `missing` in the order `authn, authz, validation, tls`.',
    fn: 'unprotectedFlows',
    cases: casesFrom(unprotRef, [[DOCS_DFD], [SHOP_DFD], [{ zones: { pub: 0, app: 1, db: 2 }, elements: [{ id: 'u', type: 'external', zone: 'pub' }, { id: 'api', type: 'process', zone: 'app' }, { id: 's', type: 'store', zone: 'db' }, { id: 'w', type: 'process', zone: 'app' }], flows: [{ id: 'f1', from: 'u', to: 'api', data: [], controls: ['tls'] }, { id: 'f2', from: 'api', to: 's', data: [], controls: ['tls', 'authn', 'validation', 'authz'] }, { id: 'f3', from: 's', to: 'w', data: [], controls: [] }, { id: 'f4', from: 'api', to: 'w', data: [], controls: [] }] }]]),
    starter: S('unprotectedFlows(dfd)'),
    solution: UNPROT_SRC,
    hints: ['Skip flows that stay inside one zone.', 'Build the required set from the three rules, then filter the canonical list.'],
    explanation: 'The findings read like review comments: the browser login arrow has TLS but no gateway authentication or validation, the API writes to the documents database without a scoped database role, and the database-to-API read path has no TLS at all. Outbound arrows to less trusted zones only need TLS here; whether the receiver trusts you is the receiver\'s boundary.',
    skills: ['threat-modeling', 'authorization'],
    reviewOf: ref(M, 'trust-boundaries', 'attack-surface'),
  }),
  fnEx({
    slug: 'where-data-goes',
    title: 'Where does this data travel?',
    prompt: 'Export `whereDataGoes(dfd, data)`. Each flow has `data`, an array of labels like `\'email\'`. Return `{ elements, zones, leaves }`: the ids of every element that **receives** a flow carrying `data` (sorted, unique), the zones of those elements (sorted, unique), and `leaves: true` if any receiver is an `external` element.',
    fn: 'whereDataGoes',
    cases: casesFrom(whereRef, [[DOCS_DFD, 'email'], [DOCS_DFD, 'credentials'], [SHOP_DFD, 'email'], [SHOP_DFD, 'ssn']]),
    starter: S('whereDataGoes(dfd, data)'),
    solution: WHERE_SRC,
    hints: ['Collect `f.to` for every flow whose `data` includes the label.', "Put the receivers in a Set and sort them. Look each id up in a Map of the elements to get its zone (sorted, unique) and to see whether any receiver has `type === 'external'`."],
    explanation: '"Where does PII go?" is a common follow-up, and the honest answer is usually "more places than the main database". Here email reaches the audit log and leaves the system to a partner, both of which need their own retention and access answers.',
    skills: ['threat-modeling', 'privacy-engineering'],
  }),
  outputEx({
    slug: 'output-crossings',
    title: 'Crossing or not?',
    code: code`
      const zones = { internet: 0, app: 1, data: 2 };
      const zoneOf = { browser: 'internet', api: 'app', worker: 'app', db: 'data' };
      const flows = [['browser', 'api'], ['api', 'worker'], ['worker', 'db'], ['db', 'api']];
      for (const [a, b] of flows) {
        const ta = zones[zoneOf[a]];
        const tb = zones[zoneOf[b]];
        const kind = ta === tb ? 'internal' : tb > ta ? 'inbound' : 'outbound';
        console.log(a + ' -> ' + b + ': ' + kind);
      }`,
    hints: ['Compare the trust level of each end.'],
    explanation: 'Browser to API and worker to database go into more trusted zones (inbound), so they need authentication and validation. API to worker stays in one zone. Database to API is outbound: the data flows back toward a less trusted zone, which still needs TLS.',
  }),
  parsonsEx({
    slug: 'parsons-crossings',
    title: 'Crossing flow ids',
    prompt: 'Arrange the lines into `crossingIds(dfd)`, which returns the ids of flows whose ends are in different zones.',
    lines: [
      'function crossingIds(dfd) {',
      '  const zoneOf = new Map();',
      '  for (const e of dfd.elements) zoneOf.set(e.id, e.zone);',
      '  return dfd.flows',
      '    .filter((f) => zoneOf.get(f.from) !== zoneOf.get(f.to))',
      '    .map((f) => f.id);',
      '}',
    ],
    distractors: ['    .filter((f) => f.from !== f.to)'],
    hints: ['The map must be filled before the filter reads it.'],
    explanation: 'The zone map is built first, then flows are filtered by comparing zones and mapped to ids. The distractor compares element ids, which is true for almost every flow and finds "crossings" everywhere.',
    skills: ['threat-modeling'],
  }),
  spotEx({
    slug: 'spot-inbound-reversed',
    title: 'The login arrow passes review',
    prompt: 'For the browser-to-gateway flow (internet, trust 0, to edge, trust 1) with only TLS, `unprotectedFlows` reports nothing, while the outbound worker-to-partner flow is flagged for missing `authn` and `validation`. Click the buggy line.',
    code: code`
      function unprotectedFlows(dfd) {
        const el = new Map(dfd.elements.map((e) => [e.id, e]));
        const out = [];
        for (const f of dfd.flows) {
          const a = el.get(f.from), b = el.get(f.to);
          const ta = dfd.zones[a.zone], tb = dfd.zones[b.zone];
          if (ta === tb) continue;
          const need = ['tls'];
          if (ta > tb) need.push('authn', 'validation');
          if (b.type === 'store') need.push('authz');
          const missing = need.filter((c) => !f.controls.includes(c));
          if (missing.length) out.push({ id: f.id, missing });
        }
        return out;
      }`,
    bugLines: [9],
    hints: ['Which direction is "into a more trusted zone"?'],
    explanation: 'Line 9 treats flows toward **less** trusted zones as inbound. The condition must be `tb > ta`: the destination is more trusted than the source. As written, the internet-facing login arrow skips authentication and validation, the exact opposite of the rule.',
    skills: ['threat-modeling', 'debugging'],
  }),
  matchEx({
    slug: 'match-dfd-elements',
    title: 'DFD element types',
    prompt: 'Match each part of a data-flow diagram with an example from a SaaS design.',
    pairs: [
      ['External entity', 'A customer browser or partner system'],
      ['Process', 'The API service or a background worker'],
      ['Data store', 'Postgres, object storage, or the audit log'],
      ['Data flow', 'An HTTPS request carrying a document'],
      ['Trust boundary', 'The line between the internet and the edge'],
    ],
    hints: ['Which ones do you run, which do you store in, and which do you not control?'],
    explanation: 'Five element types are enough for an interview DFD. The useful habit is labeling each arrow with its data, because that is what tells you which stores and boundaries matter.',
  }),
  writtenEx({
    slug: 'written-secure-this',
    title: 'Mock answer: "How would you secure this?"',
    difficulty: 2,
    prompt: 'Interviewer: **"Here is your design for a file-sharing app: browser -> CDN -> API -> Postgres; uploads go straight to object storage with presigned URLs; a thumbnail worker reads uploads and writes thumbnails. How would you secure this? You have about five minutes."** Write your spoken answer (8 to 12 sentences). Walk the trust boundaries, name the sensitive assets, and give at least one concrete control per crossing arrow you discuss.',
    starter: 'Boundaries I would draw:\n\nCrossing arrows and their controls:\n\nSensitive assets:\n\nWhat I would look at next:\n',
    solution:
      'I would start by drawing trust boundaries on this diagram: the internet to the CDN and API, the app network to the data tier, and object storage, which the browser reaches directly. The browser-to-API arrow is the main entry point: TLS, session or token authentication, input validation, and per-user rate limits at the edge. Authorization happens in the API, not the CDN, because only the API knows that file 123 belongs to workspace 9 and who it is shared with. The presigned upload arrow crosses straight from the internet into storage, so the URL itself is the authorization: it should be scoped to one object key, one method (PUT), a size limit, and a short expiry of a few minutes. The API-to-Postgres arrow is internal, but I would still use a database role limited to the tables the API needs, with TLS, so a bug in one component does not expose everything. The thumbnail worker processes untrusted files, which is a classic place for parser exploits, so it gets its own role that can read uploads and write thumbnails but cannot read user tables, and it runs with memory and time limits. The sensitive assets are the files themselves, sharing permissions in Postgres, and session tokens. Downloads should also go through short-lived signed URLs checked against sharing rules, not public buckets. If I had more time I would prioritize these threats, starting with broken authorization on file access because that is the most likely cross-customer data leak.',
    rubric: [
      { id: 'mid-boundaries', label: 'Mid bar: draws trust boundaries on the existing design instead of listing generic controls.' },
      { id: 'mid-entry-controls', label: 'Mid bar: gives authentication, validation, and TLS for the main internet entry point.' },
      { id: 'mid-authz-placement', label: 'Mid bar: places resource-level authorization in the service that knows ownership (the API), not at the CDN or gateway.' },
      { id: 'mid-presigned', label: 'Mid bar: scopes presigned URLs (one key, method, size, short expiry).' },
      { id: 'senior-least-privilege', label: 'Senior bar: applies least privilege inside the network (separate database roles for API and worker) and explains the blast radius it limits.' },
      { id: 'senior-untrusted-processing', label: 'Senior bar: identifies the thumbnail worker as processing untrusted input and isolates it.' },
      { id: 'senior-prioritized-next', label: 'Senior bar: ends with a prioritized next step tied to the most likely real-world failure (cross-customer access).' },
    ],
    hints: ['Boundaries, then each crossing arrow, then assets, then what you would prioritize.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The difference is not more controls but better aim: least privilege that limits blast radius, recognizing untrusted file processing, and a prioritized next step.',
    skills: ['threat-modeling', 'system-design'],
  }),
  codeEx({
    slug: 'attack-surface',
    title: 'Challenge: rank the entry points',
    difficulty: 3,
    prompt:
      'Export `attackSurface(dfd)`. An **entry point** is a flow whose `from` element has `type: \'external\'`. For each entry point (in input order):\n\n' +
      '1. Walk the diagram from the entry flow\'s `to` element, following flows forward (`from` -> `to`). Keep a **visited set**: the diagram may contain cycles (an API and a worker calling each other).\n' +
      '2. Stores are terminal: record them as reached and do not follow flows out of them. Do not walk into `external` elements.\n' +
      '3. `score` is the sum of the reached stores\' `sensitivity` (default 1), **doubled** if the entry flow\'s `controls` does not include `\'authn\'`.\n\n' +
      'Return `[{ entry, reaches, score }]` with `reaches` sorted, ordered by `score` descending, then `entry` id ascending.',
    starter: S('attackSurface(dfd)'),
    solution: SURFACE_SRC,
    tests: [
      t('document-sharing design', `${has('attackSurface')}
        const dfd = ${JSON.stringify(DOCS_DFD)};
        assert.deepStrictEqual(mod.attackSurface(dfd), ${JSON.stringify(surfaceRef(structuredClone(DOCS_DFD)))});`),
      t('presigned upload straight into a store', `${has('attackSurface')}
        const dfd = ${JSON.stringify(SHOP_DFD)};
        assert.deepStrictEqual(mod.attackSurface(dfd), [
          { entry: 'a', reaches: ['orders-db'], score: 4 },
          { entry: 'b', reaches: ['uploads'], score: 4 },
          { entry: 'd', reaches: ['events'], score: 2 },
        ]);`),
      t('a cycle between processes terminates', `${has('attackSurface')}
        const dfd = { zones: { i: 0, a: 1 }, elements: [
          { id: 'u', type: 'external', zone: 'i' }, { id: 'p', type: 'process', zone: 'a' },
          { id: 'q', type: 'process', zone: 'a' }, { id: 's', type: 'store', zone: 'a', sensitivity: 3 } ],
          flows: [ { id: 'in', from: 'u', to: 'p', controls: ['authn'] }, { id: 'pq', from: 'p', to: 'q', controls: [] },
            { id: 'qp', from: 'q', to: 'p', controls: [] }, { id: 'qs', from: 'q', to: 's', controls: [] }, { id: 'sp', from: 's', to: 'p', controls: [] } ] };
        assert.deepStrictEqual(mod.attackSurface(dfd), [{ entry: 'in', reaches: ['s'], score: 3 }]);`),
    ],
    hints: ['Use a stack (or queue) and a `seen` set per entry point.', 'When you pop a store, record it and `continue` without pushing its outgoing flows.', 'Sort with `b.score - a.score || (a.entry < b.entry ? -1 : 1)`.'],
    explanation: 'Ranking entry points by what they can reach turns "what is exposed?" into a prioritized list. The browser login arrow reaches every store and lacks gateway authentication, so it tops the list at 20. In the shop design, the presigned upload has no authentication but only reaches low-sensitivity uploads, so it ties with the authenticated checkout arrow, which is the kind of comparison an interviewer wants to hear you make.',
    skills: ['threat-modeling', 'problem-solving'],
  }),
]);

// ---------- Lesson 2: STRIDE-lite ----------

const STRIDE_SRC = code`
  export function strideFor(element) {
    if (element.type === 'external') return ['S', 'R'];
    if (element.type === 'process') return ['S', 'T', 'R', 'I', 'D', 'E'];
    if (element.type === 'store') return element.isLog ? ['T', 'R', 'I', 'D'] : ['T', 'I', 'D'];
    if (element.type === 'flow') return ['T', 'I', 'D'];
    return [];
  }
`;
const strideRef = fromSrc(STRIDE_SRC, 'strideFor');

const PRIORITIZE_SRC = code`
  export function prioritize(threats, limit) {
    return threats
      .filter((t) => !t.mitigated)
      .map((t) => ({ id: t.id, risk: t.impact * t.likelihood }))
      .sort((a, b) => b.risk - a.risk || (a.id < b.id ? -1 : 1))
      .slice(0, limit);
  }
`;
const prioritizeRef = fromSrc(PRIORITIZE_SRC, 'prioritize');

const RESIDUAL_SRC = code`
  export function residualRisk(threats, mitigations) {
    const cut = new Map();
    for (const m of mitigations) cut.set(m.threat, (cut.get(m.threat) ?? 0) + m.reduceLikelihood);
    let before = 0;
    let after = 0;
    for (const t of threats) {
      before += t.impact * t.likelihood;
      after += t.impact * Math.max(1, t.likelihood - (cut.get(t.id) ?? 0));
    }
    const reductionPct = before ? Math.round(((before - after) / before) * 100) : 0;
    return { before, after, reductionPct };
  }
`;
const residualRef = fromSrc(RESIDUAL_SRC, 'residualRisk');

const MODEL_SRC = code`
  const CONTROL = { S: 'authn', T: 'integrity', R: 'audit', I: 'encryption', D: 'rate-limit', E: 'authz' };
  const ORDER = 'STRIDE';

  function categories(type, isLog) {
    if (type === 'external') return ['S', 'R'];
    if (type === 'process') return ['S', 'T', 'R', 'I', 'D', 'E'];
    if (type === 'store') return isLog ? ['T', 'R', 'I', 'D'] : ['T', 'I', 'D'];
    return ['T', 'I', 'D'];
  }

  export function threatModel(dfd) {
    const zoneOf = new Map(dfd.elements.map((e) => [e.id, e.zone]));
    const targets = [];
    for (const e of dfd.elements) targets.push({ id: e.id, cats: categories(e.type, e.isLog), exposed: dfd.zones[e.zone] === 0, item: e });
    for (const f of dfd.flows) {
      if (zoneOf.get(f.from) === zoneOf.get(f.to)) continue;
      targets.push({ id: f.id, cats: categories('flow'), exposed: dfd.zones[zoneOf.get(f.from)] === 0, item: f });
    }
    const threats = [];
    for (const tg of targets) {
      const controls = tg.item.controls ?? [];
      for (const c of tg.cats) {
        if (controls.includes(CONTROL[c])) continue;
        threats.push({ target: tg.id, category: c, risk: (tg.item.impact ?? 3) * (tg.exposed ? 4 : 2) });
      }
    }
    threats.sort((a, b) => b.risk - a.risk || (a.target < b.target ? -1 : a.target > b.target ? 1 : 0) || ORDER.indexOf(a.category) - ORDER.indexOf(b.category));
    return threats.slice(0, 5);
  }
`;
const modelRef = fromSrc(MODEL_SRC, 'threatModel');

const MODEL_DFD = {
  zones: { internet: 0, app: 1, data: 2 },
  elements: [
    { id: 'browser', type: 'external', zone: 'internet', impact: 2, controls: ['authn'] },
    { id: 'api', type: 'process', zone: 'app', impact: 4, controls: ['authn', 'authz', 'rate-limit'] },
    { id: 'docs-db', type: 'store', zone: 'data', impact: 5, controls: ['encryption'] },
    { id: 'audit', type: 'store', zone: 'data', impact: 3, isLog: true, controls: ['integrity'] },
  ],
  flows: [
    { id: 'login', from: 'browser', to: 'api', impact: 4, controls: ['integrity'] },
    { id: 'write', from: 'api', to: 'docs-db', controls: ['integrity', 'encryption'] },
    { id: 'log', from: 'api', to: 'audit', impact: 2, controls: [] },
  ],
};

const MODEL_DFD_2 = {
  zones: { internet: 0, app: 1 },
  elements: [
    { id: 'partner', type: 'external', zone: 'internet', controls: [] },
    { id: 'hook', type: 'process', zone: 'internet', impact: 2, controls: ['authn', 'integrity', 'audit', 'encryption', 'rate-limit', 'authz'] },
    { id: 'queue', type: 'store', zone: 'app', impact: 2, controls: [] },
  ],
  flows: [
    { id: 'p1', from: 'partner', to: 'hook', impact: 3, controls: [] },
    { id: 'p2', from: 'hook', to: 'queue', impact: 2, controls: ['integrity'] },
  ],
};

const THREATS = [
  { id: 'share-link-guessable', impact: 5, likelihood: 3, mitigated: false },
  { id: 'audit-log-editable', impact: 3, likelihood: 2, mitigated: false },
  { id: 'login-stuffing', impact: 4, likelihood: 5, mitigated: true },
  { id: 'export-no-authz', impact: 5, likelihood: 4, mitigated: false },
  { id: 'thumbnail-parser', impact: 4, likelihood: 2, mitigated: false },
  { id: 'debug-endpoint', impact: 2, likelihood: 4, mitigated: false },
];

const strideLite = lesson('stride-lite', 'STRIDE-lite in five minutes', `
## A threat model that fits in the round

Once the crossing arrows and assets are on the board, you need a fast way to generate threats that does not sound like a checklist. **STRIDE** is a mnemonic for six categories, and each maps to the property it attacks and a family of mitigations:

| letter | threat | property attacked | mitigation family |
|---|---|---|---|
| S | Spoofing | authenticity | authentication |
| T | Tampering | integrity | signatures, checksums, write permissions |
| R | Repudiation | non-repudiation | audit logging |
| I | Information disclosure | confidentiality | encryption, access control |
| D | Denial of service | availability | rate limits, quotas |
| E | Elevation of privilege | authorization | authorization checks, least privilege |

**STRIDE-per-element** keeps it short: external entities can be spoofed or deny actions (S, R); processes are exposed to all six; data stores face T, I, D (plus R if the store is a log someone could alter); data flows face T, I, D. In an interview, you do not enumerate everything. You pick the two or three elements that hold the assets, name **one threat and one mitigation each**, prioritize by impact times likelihood, and say what you are parking.

> **How this comes up in the interview**
> - "What are the biggest risks here?" Give a ranked top three with one mitigation each, not a list of twenty.
> - "We have five minutes left." Name the top threat, its mitigation, and what you would review later.
> - Security is a side quest in most product design rounds: one or two minutes of crisp threat modeling is a strong signal; fifteen minutes derails the round.

### Worked example: prioritize, then cut

\`\`\`js
function prioritize(threats, limit) {
  return threats
    .filter((t) => !t.mitigated)                                    // only open threats
    .map((t) => ({ id: t.id, risk: t.impact * t.likelihood }))       // toy 1-5 x 1-5 score
    .sort((a, b) => b.risk - a.risk || (a.id < b.id ? -1 : 1))       // highest risk first
    .slice(0, limit);                                                // say only the top few
}
\`\`\`

Line by line: drop threats that already have a mitigation, score the rest as impact times likelihood (each 1 to 5), sort descending with a stable tie-break, and keep only as many as you have time to discuss. Given an unauthorized export endpoint (5 x 4 = 20), a guessable share link (5 x 3 = 15), and a debug endpoint (2 x 4 = 8), you lead with the export endpoint. The impact-times-likelihood score is a **toy model**: real teams use richer scales, but the habit of ranking before talking is what matters.

### Common mistakes

- Reciting all six letters for every box. Pick the elements that hold assets.
- Naming threats without mitigations, or mitigations without the threat they address.
- Spending ten minutes on security in a round that is mostly about scale; say "I'd do a fuller review later" and move on.
- Treating "we use TLS" as a mitigation for every category. TLS protects flows in transit; it does nothing for elevation of privilege inside the API.
`, [
  quiz({
    slug: 'quiz-repudiation',
    prompt: 'A customer claims they never approved a $40,000 purchase order in your app, and you have no record of who clicked "approve". Which STRIDE category is this?',
    options: ['Repudiation', 'Spoofing', 'Tampering', 'Elevation of privilege'],
    answer: 0,
    hints: ['Which category is about being able to deny an action?'],
    explanation: 'Repudiation is the ability to deny having done something because there is no trustworthy record. The mitigation is an audit log recording who approved what and when, in a store the actor cannot edit.',
    skills: ['threat-modeling'],
  }),
  flashcard({
    slug: 'card-stride',
    front: 'What do the six letters of STRIDE stand for?',
    back: '**S**poofing, **T**ampering, **R**epudiation, **I**nformation disclosure, **D**enial of service, **E**levation of privilege.',
    explanation: 'Each letter pairs with a mitigation family: authentication, integrity, audit logging, encryption and access control, rate limiting, and authorization.',
  }),
  stepsEx({
    slug: 'worked-five-minute-model',
    title: 'Five minutes of STRIDE-lite',
    prompt: 'Interviewer, near the end of a document-sharing design: **"We have five minutes. What are your top security concerns?"** The board shows browser -> gateway -> API -> documents database, plus share links and an export endpoint.',
    steps: [
      { text: 'Pick the elements that hold the assets: the API (decides access), the documents database (the data), and share links (an access path that bypasses login). Say: "I\'ll take one threat per element and rank them."',
        question: 'What is the most damaging threat against the API?', options: ['Elevation of privilege: a request for another workspace\'s document succeeds because a check is missing', 'Denial of service from slow CSS', 'Spoofing of the database'], answer: 0 },
      { text: 'Elevation of privilege (broken object-level authorization) is the most common cross-customer leak. Mitigation: one authorization function every handler calls, plus tests that try another tenant\'s ids.',
        question: 'And for share links?', options: ['Information disclosure: guessable or never-expiring links leak documents', 'Repudiation of CSS changes', 'Tampering with the load balancer configuration by an outside attacker over the internet'], answer: 0 },
      { text: 'Share links get 128-bit random tokens, optional expiry, revocation, and access logging. For the database: tampering or disclosure through a compromised service, mitigated with per-service roles and encryption at rest.',
        question: 'How do you order the three?', options: ['By impact times likelihood: authorization bugs first, then links, then database compromise', 'Alphabetically', 'By which one is easiest to fix'], answer: 0 },
      { text: 'Close in one sentence each: "First, centralized authorization with cross-tenant tests. Second, unguessable, expiring, revocable share links. Third, least-privilege database roles. I\'m parking denial of service on exports and a full review of the worker for later." Ranked, mitigated, and scoped to five minutes.' },
    ],
    hints: ['Assets first, one threat and one mitigation each, then rank.'],
    explanation: 'The answer is short because it is selective: three elements, one threat each, a mitigation each, a ranking, and an explicit parking lot. That shows judgment without derailing a round that is mostly about something else.',
    skills: ['threat-modeling'],
  }),
  fnEx({
    slug: 'stride-for',
    title: 'STRIDE per element',
    prompt: 'Export `strideFor(element)`. Return the STRIDE letters that apply, in STRIDE order:\n\n- `external`: `S, R`\n- `process`: all six\n- `store`: `T, I, D`, plus `R` (between T and I) when `element.isLog` is true\n- `flow`: `T, I, D`\n- anything else: `[]`',
    fn: 'strideFor',
    cases: casesFrom(strideRef, [[{ type: 'external' }], [{ type: 'process' }], [{ type: 'store' }], [{ type: 'store', isLog: true }], [{ type: 'flow' }], [{ type: 'cloud' }]]),
    starter: S('strideFor(element)'),
    solution: STRIDE_SRC,
    hints: ['A lookup by type, with one special case for logs.'],
    explanation: 'STRIDE-per-element is a shortcut for generating threats without reciting the whole list everywhere. Logs get Repudiation because an attacker who can edit the audit log can deny what they did.',
    skills: ['threat-modeling'],
  }),
  fnEx({
    slug: 'prioritize-threats',
    title: 'Rank the open threats',
    prompt: 'Export `prioritize(threats, limit)`. Each threat is `{ id, impact, likelihood, mitigated }` with impact and likelihood from 1 to 5. Drop mitigated threats, score the rest as `risk = impact * likelihood`, sort by risk descending then id ascending, and return the first `limit` as `[{ id, risk }]`.',
    fn: 'prioritize',
    cases: casesFrom(prioritizeRef, [[THREATS, 3], [THREATS, 10], [[{ id: 'b', impact: 2, likelihood: 3, mitigated: false }, { id: 'a', impact: 3, likelihood: 2, mitigated: false }], 2], [[{ id: 'x', impact: 5, likelihood: 5, mitigated: true }], 3]]),
    starter: S('prioritize(threats, limit)'),
    solution: PRIORITIZE_SRC,
    hints: ['filter, map, sort, slice: in that order.', "`.filter((t) => !t.mitigated)`, then map to `{ id, risk: t.impact * t.likelihood }`, sort with `b.risk - a.risk` and a tie-break on id, and `.slice(0, limit)`."],
    explanation: 'The unauthorized export endpoint (20) and the guessable share link (15) lead; credential stuffing scores just as high but is already mitigated, so it is not what you talk about. Ranking first is what keeps a five-minute answer focused.',
    skills: ['threat-modeling'],
    reviewOf: ref(M, 'stride-lite', 'threat-model'),
  }),
  fnEx({
    slug: 'residual-risk',
    title: 'What does a mitigation buy?',
    prompt: 'Export `residualRisk(threats, mitigations)`. Threats are `{ id, impact, likelihood }`. Each mitigation is `{ threat, reduceLikelihood }`; several may target one threat and they add up. A threat\'s residual likelihood is `max(1, likelihood - total reduction)`. Return `{ before, after, reductionPct }`: total `impact * likelihood` before and after, and the percentage reduction rounded to an integer (0 when `before` is 0).',
    fn: 'residualRisk',
    cases: casesFrom(residualRef, [
      [THREATS, [{ threat: 'export-no-authz', reduceLikelihood: 3 }, { threat: 'share-link-guessable', reduceLikelihood: 1 }, { threat: 'share-link-guessable', reduceLikelihood: 1 }]],
      [THREATS, [{ threat: 'debug-endpoint', reduceLikelihood: 10 }]],
      [[{ id: 'a', impact: 1, likelihood: 1 }], []],
    ]),
    starter: S('residualRisk(threats, mitigations)'),
    solution: RESIDUAL_SRC,
    hints: ['Sum the reductions per threat id first.', 'Likelihood never drops below 1: a mitigation rarely makes a threat impossible.'],
    explanation: 'Quantifying residual risk is how you argue for one mitigation over another under time pressure: fixing export authorization removes far more risk than polishing the debug endpoint. The floor of 1 encodes that mitigations reduce likelihood but rarely to zero.',
    skills: ['threat-modeling'],
  }),
  outputEx({
    slug: 'output-stride-per-element',
    title: 'Threats per element',
    code: code`
      const per = { external: 'SR', process: 'STRIDE', store: 'TID', flow: 'TID' };
      const board = [
        { id: 'browser', type: 'external' },
        { id: 'api', type: 'process' },
        { id: 'audit', type: 'store', isLog: true },
        { id: 'login', type: 'flow' },
      ];
      let total = 0;
      for (const e of board) {
        let letters = per[e.type];
        if (e.isLog) letters = 'TRID';
        total += letters.length;
        console.log(e.id + ': ' + letters.split('').join(','));
      }
      console.log('threats to consider: ' + total);`,
    hints: ['A log store adds Repudiation.'],
    explanation: 'Four elements already produce 15 candidate threats, which is why you pick the elements that hold assets and name one threat each instead of enumerating all of them.',
  }),
  parsonsEx({
    slug: 'parsons-prioritize',
    title: 'Rank and cut',
    prompt: 'Arrange the lines into `prioritize(threats, limit)`: open threats only, scored, highest risk first, top `limit`.',
    lines: [
      'function prioritize(threats, limit) {',
      '  return threats',
      '    .filter((t) => !t.mitigated)',
      '    .map((t) => ({ id: t.id, risk: t.impact * t.likelihood }))',
      '    .sort((a, b) => b.risk - a.risk || (a.id < b.id ? -1 : 1))',
      '    .slice(0, limit);',
      '}',
    ],
    distractors: ['    .sort((a, b) => a.risk - b.risk || (a.id < b.id ? -1 : 1))'],
    hints: ['The map drops the `mitigated` field, so filter before it.'],
    explanation: 'Filtering must happen before the map discards `mitigated`, sorting needs the computed `risk`, and slicing comes last. The distractor sorts ascending and would lead with the least important threat.',
    skills: ['threat-modeling'],
  }),
  spotEx({
    slug: 'spot-exposure-direction',
    title: 'The login flow looks safe',
    prompt: 'In a threat model, the internet-facing login flow (browser in zone `internet`, trust 0, to the API in zone `app`) gets likelihood 2, as if it were internal, while the API-to-browser response flow gets 4. Click the buggy line.',
    code: code`
      function flowThreats(dfd, f) {
        const zoneOf = new Map(dfd.elements.map((e) => [e.id, e.zone]));
        const exposed = dfd.zones[zoneOf.get(f.to)] === 0;
        const likelihood = exposed ? 4 : 2;
        const impact = f.impact ?? 3;
        return ['T', 'I', 'D'].map((c) => ({ target: f.id, category: c, risk: impact * likelihood }));
      }`,
    bugLines: [3],
    hints: ['Who can attack a flow: the side it comes from, or the side it goes to?'],
    explanation: 'Line 3 decides exposure from the destination zone. A flow is exposed when it **starts** in the untrusted zone, because that is where an attacker controls the traffic: it should read `zoneOf.get(f.from)`.',
    skills: ['threat-modeling', 'debugging'],
  }),
  matchEx({
    slug: 'match-stride-mitigations',
    title: 'Threat to mitigation family',
    prompt: 'Match each STRIDE category with the mitigation family that addresses it.',
    pairs: [
      ['Spoofing', 'Authentication'],
      ['Tampering', 'Signatures and checksums'],
      ['Repudiation', 'Audit logging'],
      ['Information disclosure', 'Encryption and access control'],
      ['Denial of service', 'Rate limits and quotas'],
      ['Elevation of privilege', 'Authorization checks'],
    ],
    hints: ['Each threat attacks one property; the mitigation restores it.'],
    explanation: 'Knowing the pairing lets you generate a mitigation the moment you name a threat, which keeps a short threat model complete.',
  }),
  writtenEx({
    slug: 'written-top-risks',
    title: 'Mock answer: top risks of a share-link feature',
    difficulty: 2,
    reviewOf: ref(M, 'stride-lite', 'written-launch-triage'),
    prompt: 'Interviewer: **"Your document app is adding public share links: anyone with the link can view a document, no login. Give me the top three security risks and what you would do about each. Keep it to about two minutes."** Write your spoken answer (6 to 10 sentences).',
    starter: 'Risk 1 and mitigation:\n\nRisk 2 and mitigation:\n\nRisk 3 and mitigation:\n\nWhat I am parking:\n',
    solution:
      'The asset is the document, and the new access path skips login, so I would rank threats on that path. First, information disclosure through guessable or leaked links: tokens are 128 bits from a secure random generator, never sequential ids, and links can expire and be revoked by the owner. Second, links outliving the intent: someone shares a link, then leaves the company or the document becomes sensitive. Mitigations are owner-visible link lists, default expiry for workspaces that want it, an admin policy to disable public links, and revocation that takes effect immediately rather than after a cache TTL. Third, repudiation and investigation: if a document leaks, we need to know which link was used, so each view through a link is logged with link id, time, and coarse client information. Denial of service through a viral link is real but lower impact; normal caching and rate limits cover it. I am parking deeper questions like watermarking and download prevention, which are product decisions.',
    rubric: [
      { id: 'mid-asset', label: 'Mid bar: names the asset (the document) and the new access path that bypasses login.' },
      { id: 'mid-token-strength', label: 'Mid bar: requires unguessable random tokens instead of ids.' },
      { id: 'mid-expiry-revocation', label: 'Mid bar: includes expiry and owner revocation.' },
      { id: 'mid-ranked', label: 'Mid bar: gives exactly a ranked top three with one mitigation each.' },
      { id: 'senior-admin-policy', label: 'Senior bar: adds an admin or tenant-level policy (disable public links, default expiry), recognizing enterprise customers\' needs.' },
      { id: 'senior-access-log', label: 'Senior bar: logs link usage so a leak can be investigated (repudiation), and says what is deliberately parked.' },
    ],
    hints: ['Asset, ranked threats, one mitigation each, then a parking lot.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior additions come from thinking about who else cares (tenant admins) and what happens after something goes wrong (investigation).',
    skills: ['threat-modeling'],
  }),
  writtenEx({
    slug: 'written-launch-triage',
    title: 'Senior follow-up: the launch is in two weeks',
    difficulty: 3,
    prompt: 'Interviewer: **"The security review for the share-links launch came back with twelve findings. The launch is in two weeks and the PM wants to ship. How do you decide what blocks the launch and what does not, and how do you make the rest stick?"** Write your spoken answer (8 to 12 sentences). Use at least one concrete example of a finding in each bucket.',
    starter: 'How I would rank the findings:\n\nWhat blocks launch (examples):\n\nWhat ships with a compensating control (examples):\n\nWhat becomes follow-up work, and how it gets tracked:\n\nWho signs off:\n',
    solution:
      'I would score each finding by impact and likelihood, but also by reversibility: a leak of customer documents cannot be undone, while a missing rate limit can be added after launch. Anything that can expose another customer\'s data, or that would be expensive to fix once links exist in the wild, blocks launch. Guessable tokens are the clearest example, because once links are emailed around we cannot change their format without breaking them. Missing revocation is another, because the first enterprise customer who asks to kill a link needs it on day one. Some findings can ship with a compensating control: if per-link view logging is not ready, we can log at the gateway with the token hashed and backfill the product view later. Other findings, like rate limits on viral links or watermarking, become follow-up tickets with an owner and a date, and I would put them on the launch checklist as "accepted risk until date X" so they do not quietly disappear. We could also reduce the risk by launching behind a flag, to new workspaces first, with public links off by default for enterprise tenants. Risk acceptance should be explicit: the security reviewer and the engineering manager sign off on the accepted list, not just me. After launch I would watch link creation and views by tenant for anomalies, and revisit the accepted risks at the date we set. That way the launch is not blocked by everything, and nothing important is silently dropped.',
    rubric: [
      { id: 'mid-ranking', label: 'Mid bar: ranks findings by impact and likelihood rather than treating all twelve as equal.' },
      { id: 'mid-blockers', label: 'Mid bar: names at least one concrete launch blocker (for example, guessable tokens or cross-tenant access).' },
      { id: 'mid-follow-up', label: 'Mid bar: turns non-blockers into tracked follow-up work with owners.' },
      { id: 'senior-reversibility', label: 'Senior bar: uses reversibility or cost-of-fixing-later as a criterion (token format cannot change after links spread).' },
      { id: 'senior-compensating', label: 'Senior bar: proposes compensating controls or a staged rollout (flag, default-off for enterprise) to ship safely.' },
      { id: 'senior-explicit-acceptance', label: 'Senior bar: makes risk acceptance explicit, with named sign-off and a revisit date.' },
    ],
    hints: ['Which mistakes are irreversible once the feature is live?', 'What can reduce exposure without fixing the finding yet?'],
    explanation: 'This follow-up tests judgment under a deadline, not more security knowledge. Checking every Mid bar item is a solid mid-level answer; a senior answer adds reversibility as a ranking criterion, compensating controls and staged rollout, and explicit, owned risk acceptance.',
    skills: ['threat-modeling', 'senior-signals'],
  }),
  codeEx({
    slug: 'threat-model',
    title: 'Challenge: a top-5 threat model',
    difficulty: 3,
    prompt:
      'Export `threatModel(dfd)`, combining the lesson\'s rules into a ranked top five. `dfd` is `{ zones, elements, flows }`; elements are `{ id, type, zone, impact?, isLog?, controls? }` and flows are `{ id, from, to, impact?, controls? }`.\n\n' +
      '1. **Targets**: every element in input order, then every flow whose two ends are in different zones, in input order.\n' +
      '2. **Categories**: external `S,R`; process all six; store `T,I,D` plus `R` if `isLog`; flow `T,I,D`.\n' +
      '3. A category is **mitigated** if the target\'s `controls` (default `[]`) contains its control: `S: authn, T: integrity, R: audit, I: encryption, D: rate-limit, E: authz`. Skip mitigated threats.\n' +
      '4. `risk = impact * likelihood` with `impact` defaulting to 3, and likelihood 4 if the target is **exposed**, else 2. An element is exposed if its zone has trust 0; a flow is exposed if its `from` element\'s zone has trust 0.\n\n' +
      'Return the top five `{ target, category, risk }` sorted by risk descending, then target id ascending, then STRIDE order. This is a toy scoring model; real reviews weigh much more context.',
    starter: S('threatModel(dfd)'),
    solution: MODEL_SRC,
    tests: [
      t('document app', `${has('threatModel')}
        const dfd = ${JSON.stringify(MODEL_DFD)};
        assert.deepStrictEqual(mod.threatModel(dfd), ${JSON.stringify(modelRef(structuredClone(MODEL_DFD)))});`),
      t('internet-facing webhook receiver', `${has('threatModel')}
        const dfd = ${JSON.stringify(MODEL_DFD_2)};
        assert.deepStrictEqual(mod.threatModel(dfd), ${JSON.stringify(modelRef(structuredClone(MODEL_DFD_2)))});`),
      t('internal flows are not targets', `${has('threatModel')}
        const dfd = { zones: { z: 0 }, elements: [{ id: 'p', type: 'process', zone: 'z', controls: ['authn', 'integrity', 'audit', 'encryption', 'rate-limit', 'authz'] }, { id: 'q', type: 'process', zone: 'z', impact: 1, controls: ['authn', 'integrity', 'audit', 'encryption', 'rate-limit'] }],
          flows: [{ id: 'pq', from: 'p', to: 'q' }] };
        assert.deepStrictEqual(mod.threatModel(dfd), [{ target: 'q', category: 'E', risk: 4 }]);`),
    ],
    hints: ['Build the target list first, then expand each target into its categories.', 'For the STRIDE tie-break, `\'STRIDE\'.indexOf(letter)` gives the position.', 'A string comparison that returns 0 on equality lets the third key take effect.'],
    explanation: 'The model combines boundary crossings, STRIDE-per-element, mitigation checks, and exposure into one ranked list. On the document app, disclosure and denial of service on the unencrypted, internet-facing login flow lead, followed by tampering with the documents store: the order you would want to discuss them. Stating the scoring rules out loud is what makes a quick threat model defensible.',
    skills: ['threat-modeling'],
  }),
]);

export default module_(M, 'Threat Modeling a Design', [trustBoundaries, strideLite]);
