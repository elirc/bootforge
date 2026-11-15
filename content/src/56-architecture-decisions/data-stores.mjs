import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_ad.mjs';

const M = 'data-stores';
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------- build-time references ----------

function storeFitRef(patterns) {
  const reasons = [];
  for (const p of patterns) {
    if (p.multiRowTxn) reasons.push(p.name + ': multi-row transactions');
    if (p.adhoc) reasons.push(p.name + ': ad-hoc queries');
  }
  const secondary = patterns.some((p) => p.fullText) ? 'search-index' : null;
  if (reasons.length) return { recommend: 'relational', secondary, reasons };
  if (patterns.every((p) => p.keyLookupOnly)) return { recommend: 'key-value', secondary, reasons: ['all patterns are key lookups'] };
  if (patterns.every((p) => p.appendOnly)) return { recommend: 'wide-column', secondary, reasons: ['append-only, high-volume writes'] };
  return { recommend: 'document', secondary, reasons: ['self-contained aggregates read by key'] };
}

function embedRef(relations, patterns) {
  return relations.map((r) => {
    const relation = r.parent + '.' + r.child;
    if (r.sharedByParents) return { relation, decision: 'reference', reason: 'shared by many parents' };
    if (r.maxChildren === null || r.maxChildren > 100) return { relation, decision: 'reference', reason: 'unbounded or large' };
    if (patterns.some((p) => p.reads.includes(r.child) && !p.reads.includes(r.parent))) return { relation, decision: 'reference', reason: 'read on its own' };
    return { relation, decision: 'embed', reason: 'read together and bounded' };
  });
}

function unmetRef(patterns, stores) {
  const out = {};
  for (const s of stores) {
    out[s.name] = [];
    for (const p of patterns) for (const n of p.needs) if (!s.caps.includes(n)) out[s.name].push(p.name + ':' + n);
  }
  return out;
}

function minimalRef(patterns, stores) {
  const serves = (s, p) => p.needs.every((n) => s.caps.includes(n));
  const unservable = patterns.filter((p) => !stores.some((s) => serves(s, p))).map((p) => p.name).sort();
  const servable = patterns.filter((p) => stores.some((s) => serves(s, p)));
  let best = null;
  for (let mask = 0; mask < 1 << stores.length; mask++) {
    const set = stores.filter((_, i) => mask & (1 << i));
    if (!servable.every((p) => set.some((s) => serves(s, p)))) continue;
    const names = set.map((s) => s.name).sort();
    const cost = set.reduce((a, s) => a + s.opsCost, 0);
    const key = names.join(',');
    if (!best || names.length < best.names.length || (names.length === best.names.length && (cost < best.cost || (cost === best.cost && key < best.key)))) best = { names, cost, key, set };
  }
  const assignment = {};
  for (const p of servable) {
    const fits = best.set.filter((s) => serves(s, p)).sort((a, b) => a.opsCost - b.opsCost || cmp(a.name, b.name));
    assignment[p.name] = fits[0].name;
  }
  return { stores: best.names, assignment, unservable, opsCost: best.cost };
}

function keyRef(parts) {
  return parts.map(([label, value, width]) => {
    let v = typeof value === 'number' && width ? String(value).padStart(width, '0') : String(value);
    v = v.split('#').join('%23');
    return label + '#' + v;
  }).join('#');
}

function servesRef(table, query) {
  const indexes = [{ name: 'base', pk: table.pk, sk: table.sk }, ...(table.gsis ?? [])];
  for (const ix of indexes) {
    if (!query.eq.includes(ix.pk)) continue;
    if (!query.eq.every((f) => f === ix.pk || (ix.sk && f === ix.sk))) continue;
    if (query.range && query.range !== ix.sk) continue;
    return ix.name;
  }
  return 'scan';
}

function queryItemsRef(items, pk, skPrefix, opts) {
  const rows = items.filter((i) => i.pk === pk && i.sk.startsWith(skPrefix)).sort((a, b) => cmp(a.sk, b.sk));
  if (opts.desc) rows.reverse();
  return rows.slice(0, opts.limit);
}

function hotRef(indexes, stats, limits) {
  const out = [];
  for (const ix of indexes) {
    const s = stats[ix.pk] ?? { distinct: 0, topShare: 1 };
    const reasons = [];
    if (s.distinct < limits.minDistinct) reasons.push('low-cardinality');
    if (s.topShare > limits.maxTopShare) reasons.push('skewed');
    if (reasons.length) out.push({ index: ix.name, pk: ix.pk, reasons });
  }
  return out;
}

// ---------- fixtures ----------

const STORES = [
  { name: 'postgres', caps: ['transactions', 'joins', 'aggregations', 'fulltext', 'json', 'key-lookup'], opsCost: 3 },
  { name: 'redis', caps: ['key-lookup', 'ttl'], opsCost: 2 },
  { name: 'opensearch', caps: ['fulltext', 'facets', 'fuzzy', 'aggregations'], opsCost: 5 },
  { name: 'dynamodb', caps: ['key-lookup', 'ttl', 'json'], opsCost: 3 },
  { name: 's3', caps: ['blobs'], opsCost: 1 },
  { name: 'clickhouse', caps: ['aggregations', 'append'], opsCost: 4 },
];
const SAAS_PATTERNS = [
  { name: 'checkout', needs: ['transactions', 'joins'] },
  { name: 'sessions', needs: ['key-lookup', 'ttl'] },
  { name: 'help-search', needs: ['fulltext'] },
  { name: 'invoice-pdfs', needs: ['blobs'] },
  { name: 'admin-reports', needs: ['aggregations', 'joins'] },
];

const ORDERS_TABLE = {
  pk: 'tenantId', sk: 'orderId',
  gsis: [{ name: 'by-customer', pk: 'customerId', sk: 'createdAt' }, { name: 'by-status', pk: 'status', sk: 'createdAt' }],
};

const ITEMS = [
  { pk: 'TENANT#acme', sk: 'ORDER#2026-01-03#o1' },
  { pk: 'TENANT#acme', sk: 'ORDER#2026-01-15#o2' },
  { pk: 'TENANT#acme', sk: 'ORDER#2026-02-01#o3' },
  { pk: 'TENANT#acme', sk: 'RETURN#ORDER#2026-01-20#r1' },
  { pk: 'TENANT#acme', sk: 'CUSTOMER#c9' },
  { pk: 'TENANT#globex', sk: 'ORDER#2026-01-05#o4' },
];

// ---------- Lesson 1: SQL or NoSQL ----------

const sqlOrNosql = lesson('sql-or-nosql', 'SQL vs NoSQL for CRUD domains', `
## Start from access patterns, default to relational

For a CRUD product the relational database is the default, and the burden of proof is on anything else. It gives you joins, constraints, multi-row transactions and ad-hoc reporting in one place, and a single well-run managed Postgres instance comfortably handles thousands of writes per second and terabytes of data (rough orders of magnitude; your hardware and query mix decide the real number). Course 54 had you defend one store choice; here you choose the **smallest set** of stores for a whole product.

Other stores earn a place when an access pattern needs something relational does badly:

- **Document store**: self-contained aggregates read and written whole by key (a user's settings document, a CMS page).
- **Key-value with TTL**: sessions, carts, rate-limit counters.
- **Wide-column / columnar**: huge append-only event streams and time-series analytics.
- **Search engine**: relevance ranking, facets, typo tolerance. It is a **secondary index fed from the source of truth**, never the source of truth itself; keeping it in sync is course 57's change-data-capture module. Postgres full-text search often covers simple search before you need a cluster.
- **Object storage**: blobs like PDFs and images; the database keeps only the key.

Inside a document model, the classic decision is **embed versus reference**: embed a child when it is always read with its parent, bounded in size, and owned by one parent; otherwise reference it by id.

### Worked example: the smallest set of stores

\`\`\`js
const serves = (store, p) => p.needs.every((n) => store.caps.includes(n));
let best = null;
for (let mask = 1; mask < 1 << stores.length; mask++) {     // every subset
  const set = stores.filter((_, i) => mask & (1 << i));
  if (!patterns.every((p) => set.some((s) => serves(s, p)))) continue;
  if (!best || set.length < best.length) best = set;        // fewer stores wins
}
\`\`\`

Line by line: a store serves a pattern only if it has **every** capability the pattern needs. Each bitmask picks one subset of stores; with six candidate stores that is just 63 subsets, so brute force is fine. A subset counts only if every pattern finds a server inside it, and the smallest such subset wins. The challenge adds tie-breaks by operating cost and name, because every extra store is something to deploy, monitor, back up and keep in sync.

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| "Postgres for orders, Mongo for products, Redis, Elasticsearch, Kafka." | The minimal set: which patterns Postgres already covers, and what each extra store costs to operate. |
| "Use Elasticsearch for search." | Whether Postgres full-text search is enough today, and the trigger (facets, typo tolerance, scale) for a cluster. |
| "NoSQL scales better." | Which pattern would actually outgrow one primary, with a number. |
| "Embed the line items." | Why: read together, bounded, owned by one order, and what changes if that stops being true. |

### Common mistakes

- Picking a store per entity instead of per access pattern.
- Treating the search index as authoritative, then losing data when it is rebuilt.
- Embedding unbounded children (comments on a post) until documents hit size limits.
- Forgetting that two stores mean a sync path between them, with lag and failure modes of its own.
`, [
  quiz({
    slug: 'quiz-relational-default',
    prompt: 'An orders domain needs: create an order with line items and decrement stock atomically; list a customer\'s orders; revenue by region for admins, with new questions every week. Which store fits best as the source of truth?',
    options: [
      'A relational database: multi-row transactions and ad-hoc reporting are its core strengths',
      'A key-value store: orders are looked up by id',
      'A search engine: admins need flexible queries',
      'A wide-column store: orders are append-only events',
    ],
    answer: 0,
    hints: ['Look for transactions across rows and ad-hoc questions.'],
    explanation: 'Atomic order-plus-stock writes and ever-changing reporting questions are exactly what relational databases do best. Key-value stores cannot answer new questions without new indexes, and a search engine should never be the source of truth.',
    skills: ['schema-design', 'architecture-decisions'],
  }),
  flashcard({
    slug: 'card-search-secondary',
    front: 'What role should a search engine play in a CRUD system\'s data architecture?',
    back: 'A **secondary, derived index**: the relational database stays the source of truth, changes flow to the index (outbox or CDC), and the index can be rebuilt from the source at any time.',
    explanation: 'If the index can be lost and rebuilt, its lag and outages are inconveniences, not data loss.',
  }),
  stepsEx({
    slug: 'worked-fts-or-cluster',
    title: 'Postgres full-text search or a search cluster?',
    prompt: 'Interviewer: "Users want to search their workspace\'s 50,000 documents by title and body. Do you add Elasticsearch?" Follow the answer and predict each move.',
    steps: [
      { text: 'Start with the requirement, not the tool: keyword search within one workspace, results under 300 ms, ranked by match quality. No facets or typo tolerance requested yet.',
        question: 'What should you check first?', options: ['Whether Postgres full-text search covers it: a tsvector column with a GIN index, scoped by workspace', 'Which Elasticsearch version to deploy', 'How many shards and replicas the search cluster needs for the expected document count and query rate'], answer: 0 },
      { text: 'A generated `tsvector` column, a GIN index, and `WHERE workspace_id = $1 AND doc @@ plainto_tsquery($2)` with `ts_rank` ordering handle tens of thousands of documents per workspace comfortably. Same transaction, same backups, no sync.',
        question: 'What would a search cluster add that you do not need yet?', options: ['A second system to sync, monitor and rebuild, with lag between a save and its appearance in search', 'Stronger consistency for documents', 'Cheaper storage'], answer: 0 },
      { text: 'A cluster means an indexing pipeline (outbox or CDC), lag, reindex procedures, and another on-call surface. That cost buys relevance tuning, facets, fuzzy matching and very large corpora, none of which are requirements today.',
        question: 'What makes the decision defensible later?', options: ['Stating the triggers for revisiting: typo tolerance, facets, or search p95 over budget at our data size', 'Promising never to add a cluster', 'Choosing the dedicated search cluster now, so the team never has to migrate the data out of Postgres later'], answer: 0 },
      { text: 'Close with the triggers and the migration path: "If we need typo tolerance or facets, or p95 search latency passes 300 ms, I add a search cluster fed from an outbox, keep Postgres as the source of truth, and switch reads behind a search interface so the change is contained." That is an ADR in spoken form.' },
    ],
    hints: ['Requirements first, then what the simple tool covers, then the triggers.'],
    explanation: 'The answer shows that the simple option meets today\'s requirements, names the concrete cost of the alternative, and states measurable triggers plus a contained migration path. That shape works for every "do you need X?" question.',
    skills: ['architecture-decisions'],
    reviewOf: ref(M, 'sql-or-nosql', 'written-fts-vs-cluster'),
  }),
  fnEx({
    slug: 'store-fit',
    title: 'Which store family fits?',
    prompt:
      'Export `storeFit(patterns)`. Each pattern is `{ name, multiRowTxn, adhoc, keyLookupOnly, appendOnly, fullText }` (booleans).\n\n' +
      '- Collect reasons in pattern order: `multiRowTxn` → `\'<name>: multi-row transactions\'`, then `adhoc` → `\'<name>: ad-hoc queries\'`. Any reason means `recommend: \'relational\'`.\n' +
      '- Otherwise, if every pattern is `keyLookupOnly` → `\'key-value\'` with reasons `[\'all patterns are key lookups\']`.\n' +
      '- Otherwise, if every pattern is `appendOnly` → `\'wide-column\'` with `[\'append-only, high-volume writes\']`.\n' +
      '- Otherwise → `\'document\'` with `[\'self-contained aggregates read by key\']`.\n\n' +
      '`secondary` is `\'search-index\'` if any pattern needs `fullText`, else `null`. Return `{ recommend, secondary, reasons }`.',
    fn: 'storeFit',
    cases: [
      [[{ name: 'checkout', multiRowTxn: true, adhoc: false, keyLookupOnly: false, appendOnly: false, fullText: false }, { name: 'reports', multiRowTxn: false, adhoc: true, keyLookupOnly: false, appendOnly: false, fullText: false }, { name: 'catalog', multiRowTxn: false, adhoc: false, keyLookupOnly: false, appendOnly: false, fullText: true }]],
      [[{ name: 'sessions', multiRowTxn: false, adhoc: false, keyLookupOnly: true, appendOnly: false, fullText: false }, { name: 'carts', multiRowTxn: false, adhoc: false, keyLookupOnly: true, appendOnly: false, fullText: false }]],
      [[{ name: 'clicks', multiRowTxn: false, adhoc: false, keyLookupOnly: false, appendOnly: true, fullText: false }]],
      [[{ name: 'pages', multiRowTxn: false, adhoc: false, keyLookupOnly: true, appendOnly: false, fullText: true }, { name: 'drafts', multiRowTxn: false, adhoc: false, keyLookupOnly: false, appendOnly: false, fullText: false }]],
    ].map((args) => ({ args, expect: storeFitRef(...args) })),
    starter: S('storeFit(patterns)'),
    solution: code`
      export function storeFit(patterns) {
        const reasons = [];
        for (const p of patterns) {
          if (p.multiRowTxn) reasons.push(p.name + ': multi-row transactions');
          if (p.adhoc) reasons.push(p.name + ': ad-hoc queries');
        }
        const secondary = patterns.some((p) => p.fullText) ? 'search-index' : null;
        if (reasons.length) return { recommend: 'relational', secondary, reasons };
        if (patterns.every((p) => p.keyLookupOnly)) return { recommend: 'key-value', secondary, reasons: ['all patterns are key lookups'] };
        if (patterns.every((p) => p.appendOnly)) return { recommend: 'wide-column', secondary, reasons: ['append-only, high-volume writes'] };
        return { recommend: 'document', secondary, reasons: ['self-contained aggregates read by key'] };
      }
    `,
    hints: ['Relational wins as soon as any pattern needs transactions or ad-hoc queries.'],
    explanation: 'One pattern needing multi-row transactions or ad-hoc queries is enough to make relational the source of truth, because those are the hardest capabilities to bolt on later. Full-text search only adds a secondary index; it never changes the primary store.',
    skills: ['schema-design', 'architecture-decisions'],
  }),
  fnEx({
    slug: 'embed-or-reference',
    title: 'Embed or reference?',
    prompt:
      'Export `embedOrReference(relations, patterns)`. Each relation is `{ parent, child, maxChildren, sharedByParents }` (`maxChildren` is a number or `null` for unbounded); each pattern is `{ name, reads }` listing the entities it reads together. For each relation, in order, decide with the first matching rule:\n\n' +
      '1. `sharedByParents` → `\'reference\'`, reason `\'shared by many parents\'`;\n' +
      '2. `maxChildren` is `null` or over 100 → `\'reference\'`, `\'unbounded or large\'`;\n' +
      '3. some pattern reads the child without the parent → `\'reference\'`, `\'read on its own\'`;\n' +
      '4. otherwise `\'embed\'`, `\'read together and bounded\'`.\n\n' +
      'Return `[{ relation, decision, reason }]` with `relation` as `\'<parent>.<child>\'`.',
    fn: 'embedOrReference',
    cases: [
      [[{ parent: 'order', child: 'lineItems', maxChildren: 50, sharedByParents: false }, { parent: 'order', child: 'customer', maxChildren: 1, sharedByParents: true }, { parent: 'post', child: 'comments', maxChildren: null, sharedByParents: false }, { parent: 'order', child: 'shipments', maxChildren: 5, sharedByParents: false }],
        [{ name: 'order-page', reads: ['order', 'lineItems', 'shipments'] }, { name: 'tracking', reads: ['shipments'] }]],
      [[{ parent: 'user', child: 'settings', maxChildren: 1, sharedByParents: false }, { parent: 'invoice', child: 'lines', maxChildren: 500, sharedByParents: false }], [{ name: 'profile', reads: ['user', 'settings'] }]],
    ].map((args) => ({ args, expect: embedRef(...args) })),
    starter: S('embedOrReference(relations, patterns)'),
    solution: code`
      export function embedOrReference(relations, patterns) {
        return relations.map((r) => {
          const relation = r.parent + '.' + r.child;
          if (r.sharedByParents) return { relation, decision: 'reference', reason: 'shared by many parents' };
          if (r.maxChildren === null || r.maxChildren > 100) return { relation, decision: 'reference', reason: 'unbounded or large' };
          if (patterns.some((p) => p.reads.includes(r.child) && !p.reads.includes(r.parent))) return { relation, decision: 'reference', reason: 'read on its own' };
          return { relation, decision: 'embed', reason: 'read together and bounded' };
        });
      }
    `,
    hints: ['Apply the rules in order and stop at the first match.'],
    explanation: 'Line items are bounded and always read with the order, so they embed. Shipments are bounded too, but the tracking page reads them alone, so they become their own documents referenced by id. Customers are shared by many orders, and comments are unbounded: both reference.',
    skills: ['schema-design'],
  }),
  fnEx({
    slug: 'unmet-requirements',
    title: 'What each store cannot do',
    prompt:
      'Export `unmetRequirements(patterns, stores)`. Each pattern is `{ name, needs }` and each store `{ name, caps }` (lists of capability names). Return an object mapping every store name to the list of `\'<pattern>:<need>\'` strings it cannot satisfy, in pattern order and then need order. A store that meets everything maps to `[]`.',
    fn: 'unmetRequirements',
    cases: [
      [SAAS_PATTERNS, STORES.slice(0, 3)],
      [[{ name: 'feed', needs: ['append', 'aggregations'] }, { name: 'profile', needs: ['key-lookup'] }], [STORES[5], STORES[3]]],
      [[{"name":"feed","needs":["range-scan","ttl"]},{"name":"audit","needs":[]}],[{"name":"kv","caps":["ttl"]},{"name":"sql","caps":["range-scan","ttl","joins"]}]],
    ].map((args) => ({ args, expect: unmetRef(...args) })),
    starter: S('unmetRequirements(patterns, stores)'),
    solution: code`
      export function unmetRequirements(patterns, stores) {
        const out = {};
        for (const s of stores) {
          out[s.name] = [];
          for (const p of patterns) {
            for (const n of p.needs) if (!s.caps.includes(n)) out[s.name].push(p.name + ':' + n);
          }
        }
        return out;
      }
    `,
    hints: ['Three nested loops: stores, then patterns, then needs.', "Set `out[store.name] = []` before the inner loops, so a store that meets everything still appears, and push `pattern.name + ':' + need` for each capability it lacks."],
    explanation: 'Postgres misses only sessions\' TTL and the PDFs\' blob storage; Redis misses almost everything; the search engine has no transactions. Laying out the gaps per store is the table you would sketch before choosing the smallest set that covers them.',
    skills: ['architecture-decisions'],
    reviewOf: ref(M, 'sql-or-nosql', 'minimal-store-set'),
  }),
  outputEx({
    slug: 'output-embed',
    title: 'Document size as children grow',
    code: code`
      const order = { id: 'o1', lines: [] };
      const bytesPerLine = 180;
      const limitBytes = 16 * 1024 * 1024;
      for (const n of [10, 1000, 100000]) {
        const size = 200 + n * bytesPerLine;
        console.log(n + ' children:', Math.round(size / 1024) + ' KB', size > limitBytes ? 'over the 16 MB document limit' : 'ok');
      }
      console.log('max children before the limit:', Math.floor((limitBytes - 200) / bytesPerLine));`,
    hints: ['Each child adds 180 bytes to one document.'],
    explanation: 'Ten line items are 2 KB and a thousand are about 176 KB, both fine. A hundred thousand children (say, comments on a viral post) is about 17.2 MB (17,578 KB), over a typical 16 MB document limit, and every read drags the whole array along long before that. Unbounded children are referenced, not embedded.',
  }),
  parsonsEx({
    slug: 'parsons-smallest-cover',
    title: 'The smallest covering set',
    prompt: 'Arrange the lines into `smallestCover(stores, coversAll)`, which tries every non-empty subset of stores and keeps the smallest one that `coversAll` accepts.',
    lines: [
      'function smallestCover(stores, coversAll) {',
      '  let best = null;',
      '  for (let mask = 1; mask < 1 << stores.length; mask++) {',
      '    const set = stores.filter((_, i) => mask & (1 << i));',
      '    if (!coversAll(set)) continue;',
      '    if (!best || set.length < best.length) best = set;',
      '  }',
      '  return best;',
      '}',
    ],
    distractors: ['  for (let mask = 1; mask <= stores.length; mask++) {'],
    hints: ['A set of n items has 2^n subsets; bit i of the mask says whether store i is in.'],
    explanation: 'Each mask from 1 to 2^n - 1 selects a different subset, the subset is skipped unless it covers every pattern, and the smallest survivor wins. The distractor loops only up to n, which visits a handful of subsets instead of all of them.',
    skills: ['architecture-decisions'],
  }),
  matchEx({
    slug: 'match-pattern-store',
    title: 'Access pattern to store',
    prompt: 'Match each access pattern with the store you would reach for.',
    pairs: [
      ['Place an order and decrement stock atomically', 'Relational database'],
      ['Session tokens that expire after 30 minutes', 'Key-value store with TTL'],
      ['Faceted product search with typo tolerance', 'Search engine fed from the source'],
      ['Billions of append-only click events for analytics', 'Columnar or wide-column store'],
      ['Generated invoice PDFs', 'Object storage, key kept in the database'],
    ],
    hints: ['Match the capability each pattern needs.'],
    explanation: 'Each store earns its place through one capability: transactions, expiry, relevance, append throughput, or cheap blobs. If a pattern does not need that capability, the relational default probably covers it.',
  }),
  quiz({
    slug: 'quiz-senior-stores',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "Which data stores would you use for this B2B project-management SaaS?" Which answer shows senior judgment?',
    options: [
      'Postgres for relational data and full-text search, Redis for sessions, S3 for files; add a search cluster once facets or typo tolerance are needed.',
      'Postgres for projects, MongoDB for comments, Cassandra for the activity feed, Elasticsearch for search, Redis for caching, Neo4j for the permission graph.',
      'MongoDB for everything, because its flexible schema lets the product change quickly without migrations slowing the team down.',
      'Whatever the team already knows best, since every database can be made to work and the choice rarely matters much in practice.',
    ],
    answer: 0,
    hints: ['Look for the smallest set, with a trigger for adding the next store.'],
    explanation: 'The first answer covers every pattern with the fewest stores and names the trigger for adding search. The second is over-engineered: six systems to sync and operate. The third gives up transactions and reporting; the fourth refuses to reason about access patterns.',
    skills: ['architecture-decisions', 'senior-signals'],
  }),
  writtenEx({
    slug: 'written-why-not-mongo',
    title: 'Mock answer: "why not MongoDB for orders?"',
    difficulty: 2,
    prompt: 'Interviewer: **"Why not MongoDB for the orders domain?"** The access patterns on the board are: (1) place an order with line items and decrement stock for each item, atomically; (2) a customer\'s order history, newest first; (3) the order detail page: order, lines and shipments; (4) admin revenue by day and region, with new questions every week. Answer in 6-10 sentences using those patterns.',
    starter: 'Pattern by pattern:\n\nWhere a document model would help:\n\nMy choice and its cost:\n\nWhat would change my mind:\n',
    solution:
      'I would keep orders in Postgres, and the access patterns are why. Pattern 1 decrements stock rows for several products and inserts an order in one transaction; a document store can do this with multi-document transactions, but it is not its strength, and the stock rows belong to other aggregates. Pattern 2 is an index on (customer_id, created_at) in either store. Pattern 3 is where a document model shines, since order, lines and shipments are read together, but in Postgres it is one indexed join on order_id, which is cheap at our scale. Pattern 4 is decisive: ad-hoc revenue questions every week need joins and aggregations, which SQL answers directly and a document store answers only through pipelines or an export to a warehouse. So the relational model wins on two of four patterns, ties on one, and loses only slightly on one. The cost of my choice is schema migrations and the join for the detail page, which I can cache or denormalize with a JSONB column if it ever matters. I would revisit if orders became self-contained documents with no cross-aggregate writes and reporting moved to a warehouse, but even then I would want a measured problem before adding a second primary store.',
    rubric: [
      { id: 'mid-per-pattern', label: 'Mid bar: walks the given access patterns one by one rather than arguing in general.' },
      { id: 'mid-txn-adhoc', label: 'Mid bar: identifies the atomic stock decrement and ad-hoc reporting as the decisive patterns.' },
      { id: 'mid-fair', label: 'Mid bar: concedes where the document model is genuinely better (the detail page read).' },
      { id: 'senior-cost', label: 'Senior bar: names the cost of the relational choice and a mitigation (cache, JSONB denormalization).' },
      { id: 'senior-trigger', label: 'Senior bar: states the condition under which the answer would change.' },
    ],
    hints: ['Score each of the four patterns.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Arguing from the patterns on the board, and conceding the one the document model wins, makes the answer hard to push back on.',
    skills: ['schema-design', 'architecture-decisions'],
  }),
  writtenEx({
    slug: 'written-fts-vs-cluster',
    title: 'Senior follow-up: Postgres FTS or a search cluster?',
    difficulty: 3,
    prompt: 'Interviewer: **"Support wants one search box over 2 million help-center articles and 30 million tickets across all customers, filtered by tenant, product and status. Typo tolerance is \'nice to have\'. Postgres full-text search or a search cluster? Present it like a short decision record."** Answer in 10-14 sentences: context with numbers, options, decision, consequences (good and bad), and revisit triggers.',
    starter: 'Context (numbers):\n\nOptions considered:\n\nDecision:\n\nConsequences (good and bad):\n\nRevisit when:\n',
    solution:
      'Context: 32 million searchable documents, growing perhaps 1 million tickets a month, filtered by tenant, product and status, with a p95 target of about 300 ms and typo tolerance as a nice-to-have. Option A is Postgres full-text search: a generated tsvector column, a GIN index, tenant as the leading filter, ts_rank for ordering. Option B is a search cluster fed from Postgres through an outbox or CDC, with Postgres remaining the source of truth. Postgres FTS handles per-tenant keyword search well, but at 30 million tickets ranking across large tenants gets expensive, facet counts across product and status are slow aggregations, and typo tolerance needs trigram indexes that grow large. A cluster gives relevance tuning, fuzzy matching and fast facets, at the cost of an indexing pipeline, seconds of lag between an edit and its visibility, reindex procedures, and another system on call. Decision: start with Postgres FTS for help-center articles, which are small and change rarely, and put tickets in a search cluster now, because tickets are the bulk of the volume and the facet requirement is real. Consequences: support sees new tickets in search a few seconds late, so the ticket view must read from Postgres, not from search; we own a CDC pipeline with lag alerting; and we need a documented rebuild that can repopulate the index from Postgres in hours, not days. The negative I would state plainly is operating cost, roughly one engineer-week to build and a few hours a month to run. I would revisit articles moving into the cluster if typo tolerance becomes a requirement, and revisit the cluster itself if ticket volume or tenant count changes the cost picture. Tenant isolation is non-negotiable: every query is filtered by tenant in the search layer, and the index mapping carries tenant_id as a mandatory filter. That keeps the system with one source of truth and one derived index that can always be rebuilt.',
    rubric: [
      { id: 'mid-context-numbers', label: 'Mid bar: states the context with numbers (document counts, growth, latency target).' },
      { id: 'mid-two-options', label: 'Mid bar: describes both options fairly, including what Postgres FTS does well.' },
      { id: 'mid-source-of-truth', label: 'Mid bar: keeps Postgres as the source of truth and the search index as derived and rebuildable.' },
      { id: 'mid-decision', label: 'Mid bar: makes a clear decision (possibly split by data set) instead of "it depends".' },
      { id: 'senior-negative-consequences', label: 'Senior bar: names negative consequences and how the design absorbs them (lag-aware reads, rebuild procedure, operating cost).' },
      { id: 'senior-triggers', label: 'Senior bar: gives concrete revisit triggers tied to requirements or volume.' },
      { id: 'senior-tenant-isolation', label: 'Senior bar: addresses tenant isolation in the search layer.' },
    ],
    hints: ['Numbers first, then two fair options, then a decision you could split by data set.', 'Say what lag means for the UI.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Splitting the decision by data set (small articles in Postgres, bulky tickets in the cluster), naming the lag consequence for the UI, and keeping a rebuild path are what make the decision record senior. Course 57 covers keeping the derived index correct.',
    skills: ['architecture-decisions', 'senior-signals'],
  }),
  fnEx({
    slug: 'minimal-store-set',
    title: 'Challenge: the minimal store set',
    difficulty: 3,
    prompt:
      'Export `minimalStoreSet(patterns, stores)`. Patterns are `{ name, needs }`, stores `{ name, caps, opsCost }` (at most 8 stores). A store **serves** a pattern if its `caps` include every one of the pattern\'s `needs`; one store must serve the whole pattern.\n\n' +
      '1. `unservable`: names of patterns no store serves, sorted.\n' +
      '2. Among all subsets of stores that serve every other pattern, choose the one with the **fewest stores**; ties by **lowest total opsCost**; then by the lexicographically smallest comma-joined sorted name list.\n' +
      '3. `assignment`: for each servable pattern, the chosen store that serves it with the lowest `opsCost` (ties by name).\n\n' +
      'Return `{ stores, assignment, unservable, opsCost }` with `stores` sorted by name and `opsCost` the chosen set\'s total. If nothing is servable, `stores` is `[]` and `opsCost` 0.',
    fn: 'minimalStoreSet',
    cases: [
      [SAAS_PATTERNS, STORES],
      [SAAS_PATTERNS.map((p) => (p.name === 'help-search' ? { ...p, needs: ['fulltext', 'facets', 'fuzzy'] } : p)), STORES],
      [[{ name: 'sessions', needs: ['key-lookup', 'ttl'] }, { name: 'profiles', needs: ['json', 'key-lookup'] }, { name: 'friends', needs: ['graph'] }], STORES],
      [[{ name: 'kv', needs: ['key-lookup'] }], [{ name: 'b-store', caps: ['key-lookup'], opsCost: 2 }, { name: 'a-store', caps: ['key-lookup'], opsCost: 2 }]],
      [[{ name: 'graph', needs: ['graph'] }], STORES.slice(0, 2)],
    ].map((args) => ({ args, expect: minimalRef(...args) })),
    starter: S('minimalStoreSet(patterns, stores)'),
    solution: code`
      export function minimalStoreSet(patterns, stores) {
        const serves = (s, p) => p.needs.every((n) => s.caps.includes(n));
        const unservable = patterns.filter((p) => !stores.some((s) => serves(s, p))).map((p) => p.name).sort();
        const servable = patterns.filter((p) => stores.some((s) => serves(s, p)));
        let best = null;
        for (let mask = 0; mask < 1 << stores.length; mask++) {
          const set = stores.filter((_, i) => mask & (1 << i));
          if (!servable.every((p) => set.some((s) => serves(s, p)))) continue;
          const names = set.map((s) => s.name).sort();
          const cost = set.reduce((a, s) => a + s.opsCost, 0);
          const key = names.join(',');
          const better = !best || names.length < best.names.length ||
            (names.length === best.names.length && (cost < best.cost || (cost === best.cost && key < best.key)));
          if (better) best = { names, cost, key, set };
        }
        const assignment = {};
        for (const p of servable) {
          const fits = best.set.filter((s) => serves(s, p)).sort((a, b) => a.opsCost - b.opsCost || (a.name < b.name ? -1 : 1));
          assignment[p.name] = fits[0].name;
        }
        return { stores: best.names, assignment, unservable, opsCost: best.cost };
      }
    `,
    hints: ['Start the mask at 0 so the empty set is considered when nothing is servable.', 'Compare candidates by size, then cost, then the joined name string.', 'Compute the assignment only from the winning set.'],
    explanation: 'For the SaaS patterns, Postgres plus Redis plus S3 covers everything, search included, through full-text search. Requiring facets and fuzzy matching adds the search engine as a fourth store. Profiles and sessions both fit one key-value store with TTL and JSON, so one store beats a cheaper pair, and the friend graph is reported as unservable instead of silently forcing a seventh system. The minimal set is the argument against "one database per entity": every store you add must justify itself with a pattern nothing else serves.',
    skills: ['architecture-decisions'],
  }),
]);

// ---------- Lesson 2: key design ----------

const keyDesign = lesson('key-design', 'Partition-key and sort-key design', `
## Design the keys for the queries you will run

Key-value and wide-column stores (DynamoDB-style tables, Cassandra) answer only the queries their keys were designed for. Every item has a **partition key (PK)**, which picks the partition, and usually a **sort key (SK)**, which orders items inside it. A query names one PK value exactly and optionally a range or prefix of SKs. Anything else is a **scan** of the whole table.

Patterns that make this work:

- **Composite keys** pack several fields into one string so one query fetches a whole slice: PK \`TENANT#acme\`, SK \`ORDER#2026-01-15#o2\`. A prefix query (\`begins_with(SK, 'ORDER#2026-01')\`) returns January's orders in date order.
- **Sortable encodings**: zero-pad numbers (\`SEQ#000042\`) and use ISO dates, because SKs sort as strings.
- **Global secondary indexes (GSIs)** re-key the same items for another access pattern (orders by customer, by status). Each GSI costs write throughput and storage.
- **Single-table design** puts several entity types in one table so related items share a partition. It saves round trips and costs readability and flexibility.

Write the **query list first**. A new access pattern later means a new GSI and a backfill. And watch the partition key's cardinality: a PK like \`status\` with five values, or one huge tenant taking 40% of traffic, creates a **hot partition**. Course 29 covered hot keys and salting; here you spot the risk at design time.

### Worked example: building a composite key without template literals

\`\`\`js
function compositeKey(parts) {
  return parts.map(([label, value, width]) => {
    let v = typeof value === 'number' && width
      ? String(value).padStart(width, '0')   // sortable as a string
      : String(value);
    v = v.split('#').join('%23');            // the separator cannot appear in a value
    return label + '#' + v;
  }).join('#');
}
compositeKey([['TENANT', 'acme'], ['SEQ', 42, 6]]);   // 'TENANT#acme#SEQ#000042'
\`\`\`

Line by line: each part is a label and a value; numbers with a width are zero-padded so \`000042\` sorts before \`000100\`; any \`#\` inside a value is escaped so it cannot be mistaken for a separator; then label and value are joined, and parts are joined with the same separator.

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| "PK is the tenant id, SK is the order id." | The full query list, and which index serves each one. |
| "Add an index for that." | What a GSI costs (write amplification, a backfill) and whether a composite SK avoids it. |
| "Tenants spread the load." | The skew: what share of traffic the largest tenant sends, and what happens to its partition. |
| Designs keys for today's screens. | Names the pattern that would force a redesign and how it would be backfilled. |

### Common mistakes

- Sorting numbers as strings without padding, so \`ORDER#10\` comes before \`ORDER#9\`.
- Choosing a low-cardinality partition key (status, country) that funnels writes into a few partitions.
- Filtering after a scan and calling it a query.
- Using \`includes\` instead of a prefix match, which also matches keys that merely contain the text.
`, [
  quiz({
    slug: 'quiz-pk-cardinality',
    prompt: 'A table of support tickets uses `status` (open, pending, closed) as its partition key. What is the main risk?',
    options: [
      'Hot partitions: three values put almost all writes on one or two partitions',
      'Tickets cannot be sorted by date',
      'Status strings are too long to use as a key and exceed the partition key size limit',
      'Queries by ticket id become strongly consistent',
    ],
    answer: 0,
    hints: ['How many distinct partition key values are there?'],
    explanation: 'A partition key with three values can never spread load beyond three partitions, and "open" takes nearly all new writes. Use a high-cardinality key (tenant or ticket id) and put status in a GSI or the sort key.',
    skills: ['partitioning'],
  }),
  flashcard({
    slug: 'card-pk-sk',
    front: 'What do the partition key and sort key each do in a key-value table design?',
    back: 'The **partition key** picks which partition holds the item; a query must name one PK value exactly. The **sort key** orders items inside that partition, so a query can take a range or prefix of SKs in order.',
    explanation: 'Every efficient query is "one PK, a slice of SKs"; anything else is a scan or needs another index.',
  }),
  stepsEx({
    slug: 'worked-design-keys',
    title: 'Designing keys for a multi-tenant orders table',
    prompt: 'Access patterns: (1) an order by id within a tenant, (2) a tenant\'s orders for a month in date order, (3) a customer\'s recent orders, (4) a tenant\'s open orders. Design the keys.',
    steps: [
      { text: 'Every pattern is scoped to a tenant except (3), which is scoped to a customer. Start the base table with PK = `TENANT#<id>`.',
        question: 'Which sort key serves both (1) and (2) from the base table?', options: ['`ORDER#<date>#<orderId>`', '`<orderId>` alone', '`STATUS#<status>`'], answer: 0 },
      { text: 'With SK `ORDER#2026-01-15#o2`, pattern (2) is `begins_with(SK, \'ORDER#2026-01\')`, already in date order. Pattern (1) needs the date too, or a small lookup item, because an exact SK match needs the full key. The candidate says so out loud.',
        question: 'How do you serve the customer\'s recent orders?', options: ['A GSI with PK `customerId` and SK `createdAt`', 'Scan the tenant partition and filter by customer', 'Put every customer in its own table'], answer: 0 },
      { text: 'A GSI keyed by customer gives "one PK, newest SKs first". It costs an extra write per order, which is fine for a read-heavy pattern.',
        question: 'For open orders per tenant, which key avoids a hot partition?', options: ['A GSI with PK `tenantId#status` and SK `createdAt`', 'A GSI with PK `status` alone', 'No index; read all orders and filter them in the application'], answer: 0 },
      { text: 'PK `status` alone would put every tenant\'s open orders in one partition. Combining tenant and status keeps cardinality high. Close by naming the risk: one tenant with 40% of traffic is still a hot partition, so check the largest tenant\'s write rate against the per-partition limit.' },
    ],
    hints: ['One PK value per query; slices of the SK for ranges.'],
    explanation: 'Writing the query list first shows which patterns the base table serves, which need a GSI, and where a composite key raises cardinality. Ending on the largest tenant\'s share is the habit that catches hot partitions before launch.',
    skills: ['partitioning', 'schema-design'],
  }),
  fnEx({
    slug: 'composite-key',
    title: 'Build a composite key',
    prompt:
      'Export `compositeKey(parts)`. Each part is `[label, value]` or `[label, value, width]`. For each part: if `value` is a number and `width` is given, zero-pad it to `width` digits; otherwise use `String(value)`. Then replace every `#` inside the value with `%23`. Join each label and value with `#`, and join the parts with `#`.\n\n' +
      'Example: `[[\'TENANT\', \'acme\'], [\'SEQ\', 42, 6]]` → `\'TENANT#acme#SEQ#000042\'`. Build strings with `+` or `join`.',
    fn: 'compositeKey',
    cases: [
      [[['TENANT', 't1'], ['ORDER', 'o9']]],
      [[['TENANT', 'acme'], ['DAY', 20260115], ['SEQ', 7, 6]]],
      [[['USER', 'a#b'], ['N', 12345, 3]]],
      [[['ONLY', 0, 4]]],
    ].map((args) => ({ args, expect: keyRef(...args) })),
    starter: S('compositeKey(parts)'),
    solution: code`
      export function compositeKey(parts) {
        return parts.map(([label, value, width]) => {
          let v = typeof value === 'number' && width ? String(value).padStart(width, '0') : String(value);
          v = v.split('#').join('%23');
          return label + '#' + v;
        }).join('#');
      }
    `,
    hints: ['`padStart` never truncates: a number longer than the width stays as is.', 'Escape `#` with `split` and `join` so every occurrence is replaced.'],
    explanation: 'Padding makes numeric parts sort correctly as strings, and escaping the separator keeps a value like `a#b` from creating a fake extra part. A number wider than its width (`12345` at width 3) is kept whole; padding only ever adds zeros.',
    skills: ['partitioning'],
  }),
  fnEx({
    slug: 'serves-query',
    title: 'Which index serves this query?',
    prompt:
      'Export `servesQuery(table, query)`. `table` is `{ pk, sk, gsis }` where each GSI is `{ name, pk, sk }` (`sk` may be `null`). `query` is `{ eq, range }`: `eq` lists fields with equality conditions, `range` is a field with a range condition or `null`.\n\n' +
      'An index serves the query when `eq` includes the index\'s `pk`, every `eq` field is the index\'s `pk` or `sk`, and `range` (if any) is the index\'s `sk`. Check the base table first (named `\'base\'`), then GSIs in order, and return the first name that serves it, or `\'scan\'`.',
    fn: 'servesQuery',
    cases: [
      [ORDERS_TABLE, { eq: ['tenantId', 'orderId'], range: null }],
      [ORDERS_TABLE, { eq: ['customerId'], range: 'createdAt' }],
      [ORDERS_TABLE, { eq: ['status'], range: 'createdAt' }],
      [ORDERS_TABLE, { eq: ['tenantId', 'status'], range: null }],
      [ORDERS_TABLE, { eq: ['customerId'], range: 'total' }],
      [{ pk: 'sessionId', sk: null, gsis: [] }, { eq: ['sessionId'], range: null }],
    ].map((args) => ({ args, expect: servesRef(...args) })),
    starter: S('servesQuery(table, query)'),
    solution: code`
      export function servesQuery(table, query) {
        const indexes = [{ name: 'base', pk: table.pk, sk: table.sk }, ...(table.gsis ?? [])];
        for (const ix of indexes) {
          if (!query.eq.includes(ix.pk)) continue;
          if (!query.eq.every((f) => f === ix.pk || (ix.sk && f === ix.sk))) continue;
          if (query.range && query.range !== ix.sk) continue;
          return ix.name;
        }
        return 'scan';
      }
    `,
    hints: ['Put the base table first in the list of indexes, with the name `\'base\'`.', "Skip an index when `eq` lacks its `pk`, when some `eq` field is neither its `pk` nor its `sk`, or when `range` is set and is not its `sk`. Return the first index left, or `'scan'`."],
    explanation: '"Open orders for a tenant" (`tenantId` and `status`) is a scan: neither index has both fields as its keys, which is exactly why the worked example combines them into one GSI partition key. Ranges only work on the sort key, so sorting a customer\'s orders by total also falls back to a scan.',
    skills: ['partitioning', 'schema-design'],
    reviewOf: ref(M, 'key-design', 'audit-key-design'),
  }),
  fnEx({
    slug: 'query-items',
    title: 'Simulate a prefix query',
    prompt:
      'Export `queryItems(items, pk, skPrefix, opts)`. Items are `{ pk, sk, ... }`. Return the items whose `pk` equals `pk` exactly and whose `sk` **starts with** `skPrefix`, sorted by `sk` as strings ascending (reversed when `opts.desc`), and at most `opts.limit` of them.',
    fn: 'queryItems',
    cases: [
      [ITEMS, 'TENANT#acme', 'ORDER#2026-01', { limit: 10 }],
      [ITEMS, 'TENANT#acme', 'ORDER#', { limit: 2, desc: true }],
      [ITEMS, 'TENANT#acme', '', { limit: 3 }],
      [ITEMS, 'TENANT#initech', 'ORDER#', { limit: 5 }],
    ].map((args) => ({ args, expect: queryItemsRef(...args) })),
    starter: S('queryItems(items, pk, skPrefix, opts)'),
    solution: code`
      export function queryItems(items, pk, skPrefix, opts) {
        const rows = items
          .filter((i) => i.pk === pk && i.sk.startsWith(skPrefix))
          .sort((a, b) => (a.sk < b.sk ? -1 : a.sk > b.sk ? 1 : 0));
        if (opts.desc) rows.reverse();
        return rows.slice(0, opts.limit);
      }
    `,
    hints: ['Filter, sort, optionally reverse, then slice.', "Filter into a new array (exact `pk`, `sk.startsWith(skPrefix)`), sort by comparing `sk` strings, reverse when `opts.desc`, then `slice(0, opts.limit)`."],
    explanation: 'The January prefix returns two orders and skips the return item, whose key merely contains `ORDER#2026-01`. Descending with a limit of 2 is "the two latest orders", the most common feed-style query. Other tenants are never touched, which is the point of the partition key.',
    skills: ['partitioning'],
  }),
  fnEx({
    slug: 'hot-key-risks',
    title: 'Spot hot partition risks',
    prompt:
      'Export `hotKeyRisks(indexes, stats, limits)`. `indexes` is `[{ name, pk }]`; `stats` maps a field name to `{ distinct, topShare }` (the number of distinct values and the traffic share of the most common one); `limits` is `{ minDistinct, maxTopShare }`. A field with no stats counts as `{ distinct: 0, topShare: 1 }`.\n\n' +
      'For each index in order collect reasons: `\'low-cardinality\'` if `distinct < minDistinct`, then `\'skewed\'` if `topShare > maxTopShare`. Return only the risky indexes as `[{ index, pk, reasons }]`.',
    fn: 'hotKeyRisks',
    cases: [
      [[{ name: 'base', pk: 'tenantId' }, { name: 'by-status', pk: 'status' }, { name: 'by-customer', pk: 'customerId' }],
        { tenantId: { distinct: 1200, topShare: 0.35 }, status: { distinct: 4, topShare: 0.7 }, customerId: { distinct: 900000, topShare: 0.001 } },
        { minDistinct: 100, maxTopShare: 0.1 }],
      [[{ name: 'base', pk: 'deviceId' }, { name: 'by-region', pk: 'region' }], { deviceId: { distinct: 5e6, topShare: 0.0001 } }, { minDistinct: 1000, maxTopShare: 0.05 }],
      [[{"name":"base","pk":"tenantId"},{"name":"byStatus","pk":"status"},{"name":"byGhost","pk":"ghostField"}],{"tenantId":{"distinct":100,"topShare":0.1},"status":{"distinct":4,"topShare":0.7}},{"minDistinct":100,"maxTopShare":0.1}],
    ].map((args) => ({ args, expect: hotRef(...args) })),
    starter: S('hotKeyRisks(indexes, stats, limits)'),
    solution: code`
      export function hotKeyRisks(indexes, stats, limits) {
        const out = [];
        for (const ix of indexes) {
          const s = stats[ix.pk] ?? { distinct: 0, topShare: 1 };
          const reasons = [];
          if (s.distinct < limits.minDistinct) reasons.push('low-cardinality');
          if (s.topShare > limits.maxTopShare) reasons.push('skewed');
          if (reasons.length) out.push({ index: ix.name, pk: ix.pk, reasons });
        }
        return out;
      }
    `,
    hints: ['Default missing stats to the worst case.', "Use `stats[ix.pk] ?? { distinct: 0, topShare: 1 }`, push `low-cardinality` before `skewed`, and keep only indexes with at least one reason."],
    explanation: 'Status is both low-cardinality and skewed. Tenant id has plenty of values, but one tenant sends 35% of traffic, so its partition is hot even though the key "looks" fine. That second kind of risk is the one candidates usually miss. Treating missing stats as the worst case forces you to measure before launch.',
    skills: ['partitioning'],
  }),
  outputEx({
    slug: 'output-sortable-keys',
    title: 'Strings sort like strings',
    code: code`
      const raw = ['ORDER#9', 'ORDER#10', 'ORDER#100', 'ORDER#11'];
      console.log([...raw].sort().join(' '));
      const padded = raw.map((k) => 'ORDER#' + k.split('#')[1].padStart(4, '0'));
      console.log([...padded].sort().join(' '));
      console.log(['2026-1-5', '2026-01-10', '2026-1-20'].sort().join(' '));`,
    hints: ['Compare character by character: "1" sorts before "9".'],
    explanation: 'Unpadded numbers sort as 10, 100, 11, 9 because comparison is character by character. Zero-padding to a fixed width restores numeric order. Unpadded dates break the same way, which is why sort keys use ISO dates with two-digit months and days.',
  }),
  spotEx({
    slug: 'spot-begins-with',
    title: 'Returns show up in the order list',
    prompt: '`queryItems(items, \'TENANT#acme\', \'ORDER#2026-01\', 10)` returns January\'s orders plus the item `RETURN#ORDER#2026-01-20#r1`. Click the buggy line.',
    code: code`
      function queryItems(items, pk, skPrefix, limit) {
        return items
          .filter((i) => i.pk === pk)
          .filter((i) => i.sk.includes(skPrefix))
          .sort((a, b) => (a.sk < b.sk ? -1 : 1))
          .slice(0, limit);
      }`,
    bugLines: [4],
    hints: ['A prefix query and a substring search are different things.'],
    explanation: 'Line 4 uses `includes`, which matches the prefix anywhere in the key, so a return whose key contains `ORDER#2026-01` sneaks in. A sort-key prefix query is `startsWith`: it matches only keys that begin with the prefix, which is what a `begins_with` condition does in the store.',
    skills: ['debugging', 'partitioning'],
  }),
  fillEx({
    slug: 'fill-composite-key',
    title: 'Sortable composite key',
    prompt: 'Complete the key builder for a tenant\'s invoice with a zero-padded sequence number, and the prefix check that lists them.',
    template: "const sk = 'INVOICE' + ___ + String(seq).___(8, '0');\nconst pk = 'TENANT' + '#' + tenantId;\nconst isInvoice = (key) => key.___('INVOICE#');",
    blanks: [["'#'", '"#"'], ['padStart'], ['startsWith']],
    hints: ['Separator, padding, prefix match.'],
    explanation: 'The `#` separator splits label from value, `padStart` makes sequence numbers sort numerically as strings, and `startsWith` is the prefix match a sort-key query performs.',
  }),
  quiz({
    slug: 'quiz-senior-keys',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "Your table is keyed by tenantId. Product adds: list a tenant\'s overdue invoices, newest first." Which answer shows senior judgment?',
    options: [
      'Add a GSI keyed `tenantId#status` sorted by due date, backfill it, and check our largest tenant\'s write rate against one partition\'s limit.',
      'Move invoices to their own table per tenant, with a stream to a search cluster and a cache layer in front so any future query is covered.',
      'Query the tenant partition and filter overdue invoices in the application; tenants are small, so it will be fast enough for now.',
      'Add a GSI keyed by `status` so all overdue invoices across tenants sit together, sorted by due date, and the query becomes a single fast partition read.',
    ],
    answer: 0,
    hints: ['Look for an index that serves exactly this query, plus a skew check.'],
    explanation: 'The first answer serves the new pattern with one targeted index, remembers the backfill, and checks the hot-tenant risk. The second is over-engineered, the third is a scan that grows with the tenant, and the fourth creates a low-cardinality hot partition across all tenants.',
    skills: ['partitioning', 'senior-signals'],
  }),
  codeEx({
    slug: 'audit-key-design',
    title: 'Challenge: audit a key design',
    difficulty: 3,
    prompt:
      'Export `auditKeyDesign(table, patterns, stats, limits)`. `table` is `{ pk, sk, gsis: [{ name, pk, sk }] }`; each pattern is `{ name, eq, range }` with at most two `eq` fields; `stats` and `limits` are as in `hotKeyRisks` (`stats[field] = { distinct, topShare }`, missing = `{ distinct: 0, topShare: 1 }`; risky if `distinct < minDistinct` → `\'low-cardinality\'`, then `topShare > maxTopShare` → `\'skewed\'`).\n\n' +
      '1. **servedBy**: for each pattern, the first index that serves it (base table first as `\'base\'`, then GSIs in order) using the `servesQuery` rule (eq includes the index pk, every eq field is the pk or sk, range if any is the sk), else `\'scan\'`.\n' +
      '2. **risks**: run the hot-key check on the indexes that at least one pattern uses, in index order (base first), as `[{ index, pk, reasons }]`.\n' +
      '3. **suggestions**: for each scan pattern, `{ pattern, gsi: { pk, sk } }` where `pk` is the eq field with the most distinct values (ties: first in `eq`), and `sk` is: the other eq field joined with the range as `other + \'#\' + range` if both exist, else the range, else the other eq field, else `null`.\n' +
      '4. **verdict**: `\'needs-gsi\'` if any pattern is a scan, else `\'hot-partition-risk\'` if any risks, else `\'ok\'`.\n\n' +
      'Return `{ patterns: [{ name, servedBy }], risks, suggestions, verdict }`.',
    starter: S('auditKeyDesign(table, patterns, stats, limits)'),
    solution: code`
      export function auditKeyDesign(table, patterns, stats, limits) {
        const indexes = [{ name: 'base', pk: table.pk, sk: table.sk }, ...(table.gsis ?? [])];
        const stat = (f) => stats[f] ?? { distinct: 0, topShare: 1 };
        const serves = (ix, q) =>
          q.eq.includes(ix.pk) &&
          q.eq.every((f) => f === ix.pk || (ix.sk && f === ix.sk)) &&
          (!q.range || q.range === ix.sk);
        const served = patterns.map((p) => {
          const ix = indexes.find((i) => serves(i, p));
          return { name: p.name, servedBy: ix ? ix.name : 'scan' };
        });
        const used = new Set(served.map((s) => s.servedBy));
        const risks = [];
        for (const ix of indexes) {
          if (!used.has(ix.name)) continue;
          const s = stat(ix.pk);
          const reasons = [];
          if (s.distinct < limits.minDistinct) reasons.push('low-cardinality');
          if (s.topShare > limits.maxTopShare) reasons.push('skewed');
          if (reasons.length) risks.push({ index: ix.name, pk: ix.pk, reasons });
        }
        const suggestions = [];
        patterns.forEach((p, i) => {
          if (served[i].servedBy !== 'scan') return;
          let pk = p.eq[0];
          for (const f of p.eq) if (stat(f).distinct > stat(pk).distinct) pk = f;
          const other = p.eq.find((f) => f !== pk) ?? null;
          let sk = null;
          if (other && p.range) sk = other + '#' + p.range;
          else if (p.range) sk = p.range;
          else if (other) sk = other;
          suggestions.push({ pattern: p.name, gsi: { pk, sk } });
        });
        const verdict = served.some((s) => s.servedBy === 'scan') ? 'needs-gsi' : risks.length ? 'hot-partition-risk' : 'ok';
        return { patterns: served, risks, suggestions, verdict };
      }
    `,
    tests: [
      t('an orders table with a missing index', `${has('auditKeyDesign')}
        const table = { pk: 'tenantId', sk: 'orderId', gsis: [{ name: 'by-customer', pk: 'customerId', sk: 'createdAt' }] };
        const patterns = [
          { name: 'order-by-id', eq: ['tenantId', 'orderId'], range: null },
          { name: 'customer-history', eq: ['customerId'], range: 'createdAt' },
          { name: 'open-orders', eq: ['status', 'tenantId'], range: 'createdAt' },
        ];
        const stats = { tenantId: { distinct: 1200, topShare: 0.04 }, customerId: { distinct: 500000, topShare: 0.001 }, status: { distinct: 4, topShare: 0.6 } };
        assert.deepStrictEqual(mod.auditKeyDesign(table, patterns, stats, { minDistinct: 100, maxTopShare: 0.1 }), {
          patterns: [
            { name: 'order-by-id', servedBy: 'base' },
            { name: 'customer-history', servedBy: 'by-customer' },
            { name: 'open-orders', servedBy: 'scan' },
          ],
          risks: [],
          suggestions: [{ pattern: 'open-orders', gsi: { pk: 'tenantId', sk: 'status#createdAt' } }],
          verdict: 'needs-gsi',
        });`),
      t('every pattern served but one index is hot', `${has('auditKeyDesign')}
        const table = { pk: 'tenantId', sk: 'ticketId', gsis: [{ name: 'by-status', pk: 'status', sk: 'updatedAt' }, { name: 'unused', pk: 'agentId', sk: null }] };
        const patterns = [{ name: 'ticket', eq: ['tenantId', 'ticketId'], range: null }, { name: 'queue', eq: ['status'], range: 'updatedAt' }];
        const stats = { tenantId: { distinct: 50, topShare: 0.3 }, status: { distinct: 3, topShare: 0.8 } };
        assert.deepStrictEqual(mod.auditKeyDesign(table, patterns, stats, { minDistinct: 10, maxTopShare: 0.5 }), {
          patterns: [{ name: 'ticket', servedBy: 'base' }, { name: 'queue', servedBy: 'by-status' }],
          risks: [{ index: 'by-status', pk: 'status', reasons: ['low-cardinality', 'skewed'] }],
          suggestions: [],
          verdict: 'hot-partition-risk',
        });`),
      t('a clean design and single-field suggestions', `${has('auditKeyDesign')}
        const table = { pk: 'userId', sk: 'createdAt', gsis: [] };
        const stats = { userId: { distinct: 1e6, topShare: 0.0001 }, email: { distinct: 1e6, topShare: 0.000001 } };
        const limits = { minDistinct: 100, maxTopShare: 0.1 };
        assert.deepStrictEqual(mod.auditKeyDesign(table, [{ name: 'feed', eq: ['userId'], range: 'createdAt' }], stats, limits),
          { patterns: [{ name: 'feed', servedBy: 'base' }], risks: [], suggestions: [], verdict: 'ok' });
        const r = mod.auditKeyDesign(table, [{ name: 'login', eq: ['email'], range: null }, { name: 'recent', eq: ['plan'], range: 'createdAt' }], stats, limits);
        assert.deepStrictEqual(r.suggestions, [{ pattern: 'login', gsi: { pk: 'email', sk: null } }, { pattern: 'recent', gsi: { pk: 'plan', sk: 'createdAt' } }]);
        assert.strictEqual(r.verdict, 'needs-gsi');`),
    ],
    hints: ['Reuse the serves rule from `servesQuery` and the risk rule from `hotKeyRisks`.', 'Only indexes some pattern uses can be risky; an unused GSI is a cost, not a hot partition.', 'For suggestions, the partition key should be the eq field with the most distinct values.'],
    explanation: 'The audit composes the two d2 drills into the review you would give a design: every query mapped to an index, every used index checked for cardinality and skew, and every scan turned into a concrete GSI proposal. Choosing the highest-cardinality field as the suggested partition key (tenant rather than status for open orders) and folding the other field into a composite sort key is the same move as the worked example.',
    skills: ['partitioning', 'schema-design'],
  }),
]);

export default module_(M, 'Data Stores & Key Design', [sqlOrNosql, keyDesign]);
