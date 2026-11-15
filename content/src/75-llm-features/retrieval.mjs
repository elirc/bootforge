import { lesson, module_, codeEx, fnEx, quiz, outputEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard, reviewEx, diagramEx } from '../_formats.mjs';
import { ref, t, has, S, SA, FAKE } from './_local.mjs';

const M = 'retrieval';

// ---------------------------------------------------------------- Lesson 1: chunks and similarity
const chunking = lesson('chunking-embeddings', 'Chunks, Embeddings and Similarity', `
## Answering from your own data

A model knows nothing about a customer's help-center articles, contracts or tickets. **Retrieval-augmented generation (RAG)** fixes that per request: find the few passages most relevant to the question, put them in the prompt, and ask the model to answer from them and cite them.

The pipeline has two halves:

1. **Indexing**, when a document is created or edited: split it into **chunks** (a paragraph or a few hundred words), compute an **embedding** for each chunk, and store chunk text, vector and metadata (tenant, document id, title, position).
2. **Querying**, per question: embed the question, find the chunks whose vectors are closest, and build the prompt from them.

An **embedding** is a list of numbers (a vector, often hundreds or thousands long) produced by an embedding model, such that texts with similar meaning get vectors pointing in similar directions. In this course the vectors are **given**: short, made-up arrays, so you can check the arithmetic. Real ones come from a provider's embeddings endpoint, and the code around them is the same.

### Cosine similarity

Closeness is usually measured by the angle between vectors:

~~~js
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const cosine = (a, b) => dot(a, b) / (Math.sqrt(dot(a, a)) * Math.sqrt(dot(b, b)));

cosine([1, 2], [2, 1]);   // 4 / (sqrt(5) * sqrt(5)) = 0.8
cosine([1, 2], [2, 4]);   // 10 / (sqrt(5) * sqrt(20)) = 1: same direction, different length
~~~

Line by line: the dot product multiplies matching positions and adds them up; dividing by both lengths removes the effect of magnitude, so only direction counts. Cosine runs from −1 (opposite) through 0 (unrelated) to 1 (same direction). Many embedding models return **unit-length** vectors, and then cosine is just the dot product, which is what vector databases compute at scale.

### Chunking choices

- **Too large**: the relevant sentence is diluted by unrelated text, and every retrieved chunk costs many prompt tokens.
- **Too small**: a chunk loses the context that made it meaningful ("it" with no antecedent).
- **Overlap**: repeating the last few words of one chunk at the start of the next keeps an answer that straddles a boundary findable.
- **Re-index on edit**: when a document changes, delete its old chunks before inserting new ones, or search keeps returning text that no longer exists.

### Common mistakes

- Embedding whole documents, so one vector has to represent twenty topics.
- Forgetting to remove stale chunks when a document is edited or deleted.
- Comparing vectors from two different embedding models: their numbers are not comparable.
- Matching documents by id prefix (\`startsWith('doc-1')\` also matches \`doc-10\`).
- Re-embedding every chunk on every edit, even the paragraphs that did not change.
`, [
  quiz({
    slug: 'quiz-rag',
    prompt: 'Why does a help-center assistant retrieve passages and put them in the prompt, instead of relying on what the model already knows?',
    options: [
      'Retrieval makes the model respond much faster',
      'The model has never seen this tenant\'s articles',
      'Prompts without documents are billed at a higher rate',
      'Providers require documents in every chat request',
    ],
    answer: 1,
    hints: ['Where would the model have learned the content of one customer\'s private help center?'],
    explanation: 'A model only knows its training data. A tenant\'s articles, which change weekly and are private, reach it only through the prompt. Retrieval adds tokens and a search step, so it is usually slower, not faster.',
    skills: ['system-design'],
  }),
  typedFlashcard({
    slug: 'card-cosine-identical',
    front: 'What is the cosine similarity of a non-zero vector with itself (or with any vector pointing the same way)?',
    back: '`1`. Cosine measures direction only, so length does not matter.',
    accept: ['1', '1.0', 'one'],
    explanation: '`cosine([1, 2], [2, 4])` is also 1: same direction, different length.',
  }),
  stepsEx({
    slug: 'worked-cosine',
    title: 'Worked example: ranking two chunks',
    prompt: 'The question embeds to `q = [1, 2]`. Rank two chunks by cosine similarity, one step at a time.',
    steps: [
      {
        text: 'Chunk A has vector `[2, 1]`. Start with the dot product `q · A`.',
        question: 'What is `q · A`?',
        options: ['3', '4', '5', '0.8'],
        answer: 1,
      },
      {
        text: '`1 × 2 + 2 × 1 = 4`. Next, the lengths: `|q| = sqrt(1 + 4) = sqrt(5)` and `|A| = sqrt(4 + 1) = sqrt(5)`.',
        question: 'What is the cosine similarity of q and A?',
        options: ['0.4', '0.8', '1.25', '4'],
        answer: 1,
      },
      {
        text: '`4 / (sqrt(5) × sqrt(5)) = 4 / 5 = 0.8`. Chunk B has vector `[3, 6]`, three times `q`.',
        question: 'Which chunk ranks first?',
        options: [
          'A, since its numbers are closer to q',
          'B, since it points exactly the way q does',
          'A, since B is too long to compare fairly',
          'They tie, since both have a positive score',
        ],
        answer: 1,
      },
      {
        text: '`q · B = 3 + 12 = 15` and `|B| = sqrt(45) = 3 × sqrt(5)`, so cosine is `15 / (sqrt(5) × 3 × sqrt(5)) = 1`. B ranks first. The length of B does not matter, only its direction, which is exactly why cosine is used for embeddings.',
      },
    ],
    hints: ['Cosine is the dot product divided by both lengths.'],
    explanation: 'Dividing by the lengths turns the dot product into a pure measure of direction. With unit-length vectors the division is by 1, which is why vector stores often rank by the plain dot product.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-cosine',
    prompt: 'Complete the cosine similarity function.',
    template: `function cosine(a, b) {
  const dot = a.reduce((sum, x, i) => sum + x * ___, 0);
  const na = a.reduce((sum, x) => sum + x * x, 0);
  const nb = b.reduce((sum, x) => sum + x * x, 0);
  return dot / (Math.sqrt(na) * Math.___(nb));
}`,
    blanks: [['b[i]'], ['sqrt']],
    hints: ['The dot product pairs each element with the element at the same index in the other vector.'],
    explanation: 'The dot product multiplies matching positions; `na` and `nb` are squared lengths, so each needs a square root before dividing.',
  }),
  fnEx({
    slug: 'cosine',
    title: 'Cosine similarity',
    difficulty: 1,
    prompt: 'Export `cosineSimilarity(a, b)`. Return the cosine similarity rounded to 4 decimal places (`Math.round(x * 10000) / 10000`). Return `null` when the vectors have different lengths, and `0` when either vector has length zero (all zeros).',
    fn: 'cosineSimilarity',
    starter: S('cosineSimilarity(a, b)'),
    solution: `export function cosineSimilarity(a, b) {
  if (a.length !== b.length) return null;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return Math.round((dot / (Math.sqrt(na) * Math.sqrt(nb))) * 10000) / 10000;
}`,
    cases: [
      { args: [[1, 2], [2, 1]], expect: 0.8 },
      { args: [[1, 0], [0, 1]], expect: 0 },
      { args: [[1, 2, 3], [2, 4, 6]], expect: 1, label: 'same direction, different length' },
      { args: [[1, 0], [-1, 0]], expect: -1, label: 'opposite directions' },
      { args: [[1, 1], [1, 0]], expect: 0.7071, label: 'rounding to 4 places' },
      { args: [[0, 0], [1, 2]], expect: 0, label: 'edge: zero vector' },
      { args: [[1, 2], [1, 2, 3]], expect: null, label: 'edge: different lengths' },
    ],
    hints: ['Accumulate the dot product and both squared lengths in one loop, then handle the zero case before dividing.'],
    explanation: 'Checking lengths first catches vectors from different embedding models or a truncated row, which would otherwise produce a meaningless number. The zero check avoids dividing by zero (which gives `NaN` and silently breaks sorting).',
    skills: ['data-transformation'],
  }),
  outputEx({
    slug: 'out-cosine',
    title: 'Which article matches?',
    prompt: 'Predict exactly what this ranking snippet prints.',
    code: code`
      const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
      const norm = (a) => Math.sqrt(dot(a, a));
      const cos = (a, b) => dot(a, b) / (norm(a) * norm(b));
      const q = [1, 1, 0];
      for (const [id, v] of [['refunds', [2, 2, 0]], ['shipping', [0, 1, 1]], ['login', [0, 0, 3]]]) {
        console.log(id, cos(q, v).toFixed(2));
      }
    `,
    hints: ['`[2, 2, 0]` points the same way as `q`; `[0, 0, 3]` shares no non-zero position with it.'],
    explanation: '`refunds` is twice `q`, so its cosine is 1. `shipping` has dot product 1 and lengths sqrt(2) and sqrt(2), giving 0.5. `login` shares no dimension with `q`, so its dot product, and its cosine, is 0.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'chunk-text',
    title: 'Chunk text with overlap',
    prompt: 'Export `chunkText(text, { maxChars, overlap })`. Split `text` into words on whitespace (ignore empty strings). Build chunks greedily: a chunk takes words joined by single spaces while the joined length stays `<= maxChars`, but always takes at least one word (a single word longer than `maxChars` becomes its own chunk). Each next chunk starts `overlap` words before the end of the previous chunk, but always at least one word after the previous chunk\'s start. Stop once a chunk reaches the last word. Return the list of chunk strings.',
    fn: 'chunkText',
    starter: S('chunkText(text, { maxChars, overlap })'),
    solution: `export function chunkText(text, { maxChars, overlap }) {
  const words = text.split(/\\s+/).filter(Boolean);
  const chunks = [];
  let i = 0;
  while (i < words.length) {
    let j = i;
    let len = 0;
    while (j < words.length && (j === i || len + 1 + words[j].length <= maxChars)) {
      len += (j === i ? 0 : 1) + words[j].length;
      j++;
    }
    chunks.push(words.slice(i, j).join(' '));
    if (j >= words.length) break;
    i = Math.max(i + 1, j - overlap);
  }
  return chunks;
}`,
    cases: [
      { args: ['a b c d e', { maxChars: 3, overlap: 0 }], expect: ['a b', 'c d', 'e'] },
      { args: ['a b c d e', { maxChars: 3, overlap: 1 }], expect: ['a b', 'b c', 'c d', 'd e'] },
      { args: ['one two three four five six', { maxChars: 13, overlap: 1 }], expect: ['one two three', 'three four', 'four five six'], label: 'boundary: exactly maxChars fits' },
      { args: ['tiny enormousword x', { maxChars: 5, overlap: 0 }], expect: ['tiny', 'enormousword', 'x'], label: 'a word longer than maxChars' },
      { args: ['a b c', { maxChars: 3, overlap: 5 }], expect: ['a b', 'b c'], label: 'a huge overlap still makes progress' },
      { args: ['  The  printer\njams  ', { maxChars: 50, overlap: 2 }], expect: ['The printer jams'], label: 'whitespace is collapsed' },
      { args: ['', { maxChars: 10, overlap: 0 }], expect: [], label: 'edge: empty text' },
    ],
    property: { gen: "[array(int(0, 12), () => string(int(1, 6))).join(' '), { maxChars: int(3, 15), overlap: int(0, 3) }]", runs: 60 },
    hints: ['Use two indexes: `i` is where the chunk starts, `j` walks forward while the next word still fits.', 'After pushing a chunk, set `i = Math.max(i + 1, j - overlap)` so a large overlap cannot loop forever.'],
    explanation: 'The `j === i` condition guarantees at least one word per chunk, and `Math.max(i + 1, ...)` guarantees progress, so no input can loop forever. Overlap repeats the boundary words, which keeps a sentence that straddles two chunks retrievable from either. Real chunkers usually count tokens and respect paragraph breaks, but the loop is the same shape.',
    skills: ['text-parsing', 'data-transformation'],
  }),
  fnEx({
    slug: 'top-k',
    title: 'Top-k by dot product',
    prompt: 'Export `topK(query, chunks, k)`. The vectors are unit length, so rank by the **dot product** of `query` and each `chunk.vector`. Return the ids of the `k` highest-scoring chunks, highest first; break ties by `id` in ascending string order. Do not modify `chunks`.',
    fn: 'topK',
    starter: S('topK(query, chunks, k)'),
    solution: `export function topK(query, chunks, k) {
  return chunks
    .map((c) => ({ id: c.id, score: c.vector.reduce((sum, x, i) => sum + x * query[i], 0) }))
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, k)
    .map((c) => c.id);
}`,
    cases: [
      { args: [[1, 0], [{ id: 'a', vector: [0, 1] }, { id: 'b', vector: [1, 0] }, { id: 'c', vector: [0.5, 0.5] }], 2], expect: ['b', 'c'] },
      { args: [[0, 1], [{ id: 'a', vector: [0, 1] }, { id: 'b', vector: [1, 0] }], 1], expect: ['a'] },
      { args: [[1, 0], [{ id: 'z', vector: [1, 0] }, { id: 'm', vector: [1, 0] }, { id: 'a', vector: [0, 1] }], 2], expect: ['m', 'z'], label: 'ties break by id' },
      { args: [[1, 0], [{ id: 'a', vector: [1, 0] }], 5], expect: ['a'], label: 'k larger than the list' },
      { args: [[1, 0], [{ id: 'a', vector: [1, 0] }], 0], expect: [], label: 'edge: k = 0' },
      { args: [[1, 0], [{ id: 'a', vector: [-1, 0] }, { id: 'b', vector: [0, 1] }], 2], expect: ['b', 'a'], label: 'negative scores rank last' },
    ],
    property: { gen: "[[int(-3, 3), int(-3, 3)], array(int(0, 6), (i) => ({ id: pick(['e', 'd', 'c', 'b', 'a']) + i, vector: [int(-3, 3), int(-3, 3)] })), int(0, 7)]", runs: 60 },
    hints: ['Map to `{ id, score }` first (a new array), then sort, slice and map to ids.', 'A comparator `b.score - a.score || idOrder` sorts by score, then by id.'],
    explanation: 'Mapping before sorting means the input array is never reordered, which matters when the same chunk list is reused for the next question. A deterministic tie-break makes retrieval, and therefore tests and evaluations, reproducible.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-chunk-problems',
    prompt: 'Match each retrieval symptom with its most likely cause.',
    pairs: [
      ['Answers quote a paragraph that was deleted last week', 'Old chunks were not removed on edit'],
      ['Every retrieved chunk is a whole 20-page manual', 'Chunks are far too large'],
      ['Chunks like "It must be enabled first." with no context', 'Chunks are too small'],
      ['The answer is split across two adjacent chunks and missed', 'No overlap between chunks'],
      ['Scores are nonsense after switching providers', 'Vectors from two embedding models mixed'],
    ],
    hints: ['Each symptom points at one indexing decision.'],
    explanation: 'Most retrieval problems are indexing problems: stale chunks, poor chunk size, no overlap, or vectors from mixed models. They are fixed in the indexer, not in the prompt.',
  }),
  quiz({
    slug: 'quiz-stale-chunks',
    difficulty: 2,
    reviewOf: ref(M, 'chunking-embeddings', 'reindex-doc'),
    prompt: 'An article had 5 paragraphs and was edited down to 3. The indexer upserts chunks `doc-7#0` to `doc-7#2` with new text and vectors. What goes wrong?',
    options: [
      'Nothing; upserting by chunk id replaces the old chunks',
      '`doc-7#3` and `doc-7#4` remain and can still be retrieved',
      'The three new chunks get duplicate ids and are rejected',
      'Vectors for the new chunks overwrite other documents',
    ],
    answer: 1,
    hints: ['Which old chunk ids are not overwritten by the three new ones?'],
    explanation: 'Upserting only replaces ids that appear again. The last two paragraphs\' chunks are never touched, so the assistant keeps quoting text the author removed. Re-indexing must delete every chunk of the document first (or diff the set), then insert the new ones.',
    skills: ['data-integrity'],
  }),
  codeEx({
    slug: 'reindex-doc',
    title: 'Challenge: re-index a document without stale chunks',
    difficulty: 3,
    prompt: 'Export `reindexDocument(store, doc, embed)`. `store` is a `Map` from chunk id to chunk; `doc` is `{ id, tenantId, title, body, deleted? }`; `embed(text)` returns a vector (it costs money).\n\n1. Remove every chunk whose `docId` equals `doc.id` exactly (other documents, including ids such as `doc-10` when re-indexing `doc-1`, are untouched).\n2. Unless `doc.deleted` is `true`, split `doc.body` into paragraphs on blank lines (`/\\n\\s*\\n/`), trim them, drop empty ones, and store one chunk per paragraph: `{ id: doc.id + "#" + n, docId, tenantId, title, position: n, text, vector }` with `n` from 0.\n3. If a removed chunk of this document had exactly the same `text`, **reuse its vector** instead of calling `embed`.\n4. Return `{ added, removed, embedded }` (counts). Do not modify `doc`.',
    starter: S('reindexDocument(store, doc, embed)'),
    solution: code`
      export function reindexDocument(store, doc, embed) {
        const previous = new Map();
        let removed = 0;
        for (const [id, chunk] of [...store]) {
          if (chunk.docId !== doc.id) continue;
          previous.set(chunk.text, chunk.vector);
          store.delete(id);
          removed++;
        }
        let added = 0;
        let embedded = 0;
        if (doc.deleted !== true) {
          const paragraphs = doc.body.split(/\\n\\s*\\n/).map((p) => p.trim()).filter(Boolean);
          paragraphs.forEach((text, n) => {
            let vector = previous.get(text);
            if (!vector) {
              vector = embed(text);
              embedded++;
            }
            const id = doc.id + '#' + n;
            store.set(id, { id, docId: doc.id, tenantId: doc.tenantId, title: doc.title, position: n, text, vector });
            added++;
          });
        }
        return { added, removed, embedded };
      }
    `,
    tests: (() => {
      const P = "const calls = []; const embed = (text) => { calls.push(text); return [text.length, 1]; };\nconst doc = (body, extra) => Object.freeze({ id: 'doc-1', tenantId: 'acme', title: 'Refunds', body, ...extra });\n";
      return [
        t('indexes paragraphs as chunks', P + has('reindexDocument') + "const store = new Map(); const r = mod.reindexDocument(store, doc('Refunds take 5 days.\\n\\nContact support for faster refunds.'), embed); assert.deepEqual(r, { added: 2, removed: 0, embedded: 2 }); assert.deepEqual(store.get('doc-1#1'), { id: 'doc-1#1', docId: 'doc-1', tenantId: 'acme', title: 'Refunds', position: 1, text: 'Contact support for faster refunds.', vector: [35, 1] }); assert.equal(store.size, 2);"),
        t('a shorter edit leaves no stale chunks', P + "const store = new Map(); mod.reindexDocument(store, doc('A.\\n\\nB.\\n\\nC.'), embed); const r = mod.reindexDocument(store, doc('A.'), embed); assert.deepEqual([...store.keys()], ['doc-1#0']); assert.equal(r.removed, 3); assert.equal(r.added, 1);"),
        t('other documents are untouched, even doc-10', P + "const store = new Map([['doc-10#0', { id: 'doc-10#0', docId: 'doc-10', tenantId: 'acme', text: 'x', vector: [1, 1] }], ['d2#0', { id: 'd2#0', docId: 'd2', tenantId: 'globex', text: 'y', vector: [1, 1] }]]); mod.reindexDocument(store, doc('New text.'), embed); assert.ok(store.has('doc-10#0'), 'doc-10 is a different document'); assert.ok(store.has('d2#0')); assert.equal(store.size, 3);"),
        t('unchanged paragraphs reuse their vectors', P + "const store = new Map(); mod.reindexDocument(store, doc('Keep me.\\n\\nOld second.'), embed); calls.length = 0; const r = mod.reindexDocument(store, doc('Keep me.\\n\\nNew second paragraph.'), embed); assert.deepEqual(calls, ['New second paragraph.'], 'only new text is embedded'); assert.equal(r.embedded, 1); assert.deepEqual(store.get('doc-1#0').vector, [8, 1]);"),
        t('a deleted document removes everything', P + "const store = new Map(); mod.reindexDocument(store, doc('A.\\n\\nB.'), embed); const r = mod.reindexDocument(store, doc('A.\\n\\nB.', { deleted: true }), embed); assert.deepEqual(r, { added: 0, removed: 2, embedded: 0 }); assert.equal(store.size, 0);"),
        t('blank paragraphs are dropped and whitespace trimmed', P + "const store = new Map(); const r = mod.reindexDocument(store, doc('  First.  \\n \\n\\n\\n   \\n\\nSecond.'), embed); assert.equal(r.added, 2); assert.equal(store.get('doc-1#0').text, 'First.'); assert.equal(store.get('doc-1#1').text, 'Second.');"),
      ];
    })(),
    hints: ['First loop over a copy of the store (`[...store]`), collecting the old vectors by text and deleting this document\'s chunks.', 'Compare `chunk.docId === doc.id`; a string prefix check also matches `doc-10`.', 'Before calling `embed`, look the paragraph\'s text up in the old vectors you collected.'],
    explanation: 'Deleting by exact document id before inserting is what keeps edits and deletions from leaving ghosts in search. Reusing vectors for unchanged text is the cost optimisation every real indexer makes: a typo fix in one paragraph should not re-embed the whole manual.',
    skills: ['data-integrity', 'caching'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: tenant-scoped search and citations
const tenantSearch = lesson('tenant-scoped-search', 'Per-Tenant Retrieval and Citations', `
## The retrieval step is an authorization step

In a multi-tenant app, the vector index holds every customer's documents. Whatever the search returns goes into the prompt, and whatever is in the prompt can come out in the answer. So:

- **Filter by tenant before ranking**, in the query itself (a metadata filter or a per-tenant index). Never search everything and hope to filter afterwards, and never ask the model to "ignore documents from other companies".
- Apply **document permissions** too: a private draft is visible to its owner only, in retrieval exactly as in the documents list.
- Take the tenant from the **session**, never from the request body.

Filtering after a global top-k is also a correctness bug: if the five best matches belong to a large tenant, a small tenant gets zero results even when it has a relevant document.

### Worked example: building a cited context

~~~js
const hits = searchChunks(chunks, embed(question), { tenantId: user.tenantId, k: 3, minScore: 0.5 });
const context = hits.map((h, i) => '[' + (i + 1) + '] ' + h.title + '\\n' + h.text).join('\\n\\n');
const result = await client.complete({
  system: 'Answer only from the numbered documents and cite them like [1].',
  messages: [{ role: 'user', content: 'Documents:\\n' + context + '\\n\\nQuestion: ' + question }],
});
// result.text: "Refunds take five business days [2]."
~~~

Line by line: the search is scoped to the user's tenant and drops weak matches (\`minScore\`), so an unrelated question gets no context rather than random chunks. Each chunk is numbered. The documents are untrusted, so they go in the **user** message, not the system instructions. The model is asked to cite numbers, and your code maps \`[2]\` back to a document id, discarding numbers that do not exist, so the UI can link "Source: Refund policy".

### When nothing matches

If no chunk passes the threshold, do not call the model at all: return "I couldn't find that in your documents." Calling it anyway invites a confident answer from general knowledge, which looks exactly like a sourced one.

### Common mistakes

- Global top-k followed by a tenant filter (leaks if the filter is forgotten, empty results when it is not).
- \`tenantId\` read from the request body "because the client already knows it".
- Putting retrieved text into the system prompt, which gives a document author the authority of your instructions.
- Showing every retrieved chunk as a "source", whether the answer used it or not.
- Trusting citation numbers from the model without checking they refer to a document you actually sent.
`, [
  quiz({
    slug: 'quiz-filter-when',
    prompt: 'Where should the tenant filter be applied in retrieval for a multi-tenant help center?',
    options: [
      'In the search query, before ranking',
      'After a global top-k, before the prompt',
      'In the system prompt, as an instruction',
      'In the UI, when showing the sources list',
    ],
    answer: 0,
    hints: ['Which option still works if the model ignores an instruction, and still returns enough results for small tenants?'],
    explanation: 'Filtering inside the search means other tenants\' chunks are never candidates: they cannot reach the prompt, and the top-k is computed among the tenant\'s own documents. Filtering after a global top-k starves small tenants, and an instruction or a UI filter is not a control at all.',
    skills: ['authorization'],
  }),
  typedFlashcard({
    slug: 'card-tenant-filter',
    front: 'In a multi-tenant app, which value must every retrieval query filter on, taken from the session?',
    back: 'The **tenant id** (plus per-document permissions such as private drafts).',
    accept: ['tenant id', 'tenantId', 'tenant_id', 'tenant', 'the tenant id', 'the tenant'],
    explanation: 'The filter belongs in the search itself, before ranking.',
  }),
  stepsEx({
    slug: 'worked-small-tenant',
    title: 'Worked example: the tenant who gets no answers',
    prompt: 'A small customer reports that the assistant answers "I couldn\'t find that" for questions their own articles cover. Diagnose it.',
    steps: [
      {
        text: 'The search code ranks all chunks in the index, takes the top 5, then keeps those whose `tenantId` matches. The index has 2 million chunks from a large tenant and 300 from the small one.',
        question: 'For a question about refunds, what is the likely result for the small tenant?',
        options: [
          'Its own best refund chunk, ranked first',
          'Usually nothing: the top 5 are someone else\'s',
          'A mix of both tenants\' refund articles',
          'An error, because the filter runs too late',
        ],
        answer: 1,
      },
      {
        text: 'The large tenant has hundreds of refund paragraphs, so they fill the top 5, and the filter removes all of them. The small tenant\'s relevant chunk was ranked 40th and never considered. Now suppose a developer "fixes" it by removing the filter so results come back.',
        question: 'What does removing the filter cause?',
        options: [
          'Slower search, but correct answers',
          'Other tenants\' text in this tenant\'s prompts',
          'Nothing, since the model ignores foreign documents',
          'Duplicate citations in every answer',
        ],
        answer: 1,
      },
      {
        text: 'Without a filter, the large tenant\'s documents go into the small tenant\'s prompt, and the answer can quote them: a data leak. The correct fix is to apply the tenant filter **inside** the search, before ranking, so the top 5 are the top 5 of this tenant\'s chunks.',
      },
    ],
    hints: ['Think about what "top 5" means before and after the filter.'],
    explanation: 'Post-filtering is both a correctness bug (empty results for small tenants) and a security trap (the tempting fix leaks data). Scoping the search itself fixes both at once.',
    skills: ['authorization', 'debugging'],
  }),
  fillEx({
    slug: 'fill-scope-search',
    prompt: 'Complete the search so only the signed-in user\'s tenant is ranked, and weak matches are dropped.',
    template: `const hits = chunks
  .filter((c) => c.tenantId === ___.tenantId)
  .map((c) => ({ c, score: dot(c.vector, queryVector) }))
  .filter((h) => h.score >= ___)
  .sort((a, b) => b.score - a.score)
  .slice(0, k);`,
    blanks: [['user', 'req.user', 'session.user'], ['minScore']],
    hints: ['The tenant comes from the authenticated user; the threshold is a parameter of the search.'],
    explanation: 'Filtering first means ranking happens only among visible chunks. The score threshold drops chunks that are merely the least-bad match, so an unrelated question retrieves nothing instead of noise.',
  }),
  fnEx({
    slug: 'search-chunks',
    title: 'Tenant-scoped search',
    prompt: 'Export `searchChunks(chunks, query, { tenantId, k, minScore })`. Each chunk is `{ id, tenantId, vector }`. Keep only chunks of `tenantId`, score each by the dot product with `query`, keep scores `>= minScore`, sort by score (highest first, ties by `id` ascending) and return the first `k` as `{ id, score }`.',
    fn: 'searchChunks',
    starter: S('searchChunks(chunks, query, { tenantId, k, minScore })'),
    solution: `export function searchChunks(chunks, query, { tenantId, k, minScore }) {
  return chunks
    .filter((c) => c.tenantId === tenantId)
    .map((c) => ({ id: c.id, score: c.vector.reduce((sum, x, i) => sum + x * query[i], 0) }))
    .filter((h) => h.score >= minScore)
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, k);
}`,
    cases: (() => {
      const chunks = [
        { id: 'g1', tenantId: 'globex', vector: [1, 0] },
        { id: 'g2', tenantId: 'globex', vector: [1, 0] },
        { id: 'a1', tenantId: 'acme', vector: [0.5, 0] },
        { id: 'a2', tenantId: 'acme', vector: [0.25, 0] },
        { id: 'a3', tenantId: 'acme', vector: [0, 1] },
      ];
      return [
        { args: [chunks, [1, 0], { tenantId: 'acme', k: 2, minScore: 0 }], expect: [{ id: 'a1', score: 0.5 }, { id: 'a2', score: 0.25 }] },
        { args: [chunks, [1, 0], { tenantId: 'globex', k: 5, minScore: 0.5 }], expect: [{ id: 'g1', score: 1 }, { id: 'g2', score: 1 }] },
        { args: [chunks, [1, 0], { tenantId: 'acme', k: 1, minScore: 0 }], expect: [{ id: 'a1', score: 0.5 }], label: 'another tenant\'s better matches never count' },
        { args: [chunks, [1, 0], { tenantId: 'acme', k: 5, minScore: 0.25 }], expect: [{ id: 'a1', score: 0.5 }, { id: 'a2', score: 0.25 }], label: 'boundary: a score equal to minScore is kept' },
        { args: [chunks, [0, 1], { tenantId: 'acme', k: 5, minScore: 0.9 }], expect: [{ id: 'a3', score: 1 }], label: 'weak matches are dropped' },
        { args: [chunks, [1, 0], { tenantId: 'initech', k: 5, minScore: 0 }], expect: [], label: 'edge: a tenant with no chunks' },
      ];
    })(),
    property: { gen: "[array(int(0, 8), (i) => ({ id: pick(['z', 'm', 'a']) + int(0, 9) + '-' + i, tenantId: pick(['acme', 'globex']), vector: [int(-2, 2), int(-2, 2)] })), [int(-2, 2), int(-2, 2)], { tenantId: pick(['acme', 'globex']), k: int(0, 5), minScore: int(-2, 2) }]", runs: 60 },
    hints: ['Filter by tenant first, then score, then apply the threshold.', 'Sort with a tie-break on id, then `slice(0, k)`.'],
    explanation: 'The tenant filter is the first operation, so chunks from other tenants are never scored, ranked or counted towards `k`. A small tenant gets its own best matches even when a larger tenant has better ones.',
    skills: ['authorization', 'data-transformation'],
  }),
  fnEx({
    slug: 'build-context',
    title: 'Build a numbered context within a budget',
    prompt: 'Export `buildContext(hits, maxChars)`. `hits` are ranked `{ docId, title, text }` chunks. Number them from 1 and format each as `"[n] " + title + "\\n" + text`; join blocks with `"\\n\\n"`. Add blocks in order while the joined text stays `<= maxChars` (separators count); stop at the first block that does not fit. Return `{ text, sources }` where `sources` is `[{ n, docId }]` for the blocks included.',
    fn: 'buildContext',
    starter: S('buildContext(hits, maxChars)'),
    solution: `export function buildContext(hits, maxChars) {
  const blocks = [];
  const sources = [];
  let length = 0;
  for (const [i, hit] of hits.entries()) {
    const block = '[' + (i + 1) + '] ' + hit.title + '\\n' + hit.text;
    const next = length + (blocks.length ? 2 : 0) + block.length;
    if (next > maxChars) break;
    blocks.push(block);
    sources.push({ n: i + 1, docId: hit.docId });
    length = next;
  }
  return { text: blocks.join('\\n\\n'), sources };
}`,
    cases: (() => {
      const hits = [
        { docId: 'd1', title: 'Refunds', text: 'Refunds take 5 days.' },
        { docId: 'd2', title: 'Fees', text: 'No fee under 50.' },
      ];
      return [
        { args: [hits, 1000], expect: { text: '[1] Refunds\nRefunds take 5 days.\n\n[2] Fees\nNo fee under 50.', sources: [{ n: 1, docId: 'd1' }, { n: 2, docId: 'd2' }] } },
        { args: [hits, 40], expect: { text: '[1] Refunds\nRefunds take 5 days.', sources: [{ n: 1, docId: 'd1' }] } },
        { args: [hits, 59], expect: { text: '[1] Refunds\nRefunds take 5 days.\n\n[2] Fees\nNo fee under 50.', sources: [{ n: 1, docId: 'd1' }, { n: 2, docId: 'd2' }] }, label: 'boundary: exactly at the budget, separators counted' },
        { args: [hits, 58], expect: { text: '[1] Refunds\nRefunds take 5 days.', sources: [{ n: 1, docId: 'd1' }] }, label: 'boundary: one character short' },
        { args: [hits, 10], expect: { text: '', sources: [] }, label: 'edge: nothing fits' },
        { args: [[], 100], expect: { text: '', sources: [] }, label: 'edge: no hits' },
        { args: [[{ docId: 'd1', title: 'A', text: 'x' }, { docId: 'd2', title: 'B', text: 'y'.repeat(50) }, { docId: 'd3', title: 'C', text: 'z' }], 20], expect: { text: '[1] A\nx', sources: [{ n: 1, docId: 'd1' }] }, label: 'stops at the first block that does not fit' },
      ];
    })(),
    hints: ['Track the running length; the separator adds 2 characters only when a block is already there.', 'Compute the would-be length before pushing, and `break` when it exceeds the budget.'],
    explanation: 'The budget keeps the prompt within its token allowance (module 5), and stopping at the first block that does not fit preserves rank order, so a lower-ranked short chunk never displaces a better one. Returning the sources alongside the text is what lets your code verify citations later.',
    skills: ['data-transformation', 'cost-modeling'],
  }),
  fnEx({
    slug: 'parse-citations',
    title: 'Check the model\'s citations',
    prompt: 'Export `parseCitations(answer, sources)`. `sources` is `[{ n, docId }]`. Find every `[<digits>]` in `answer`. Return `{ cited, invalid }`: `cited` lists the `docId`s of valid citations, each once, in order of first appearance; `invalid` lists cited numbers (as numbers) that match no source, each once, in order of first appearance.',
    fn: 'parseCitations',
    starter: S('parseCitations(answer, sources)'),
    solution: `export function parseCitations(answer, sources) {
  const cited = [];
  const invalid = [];
  for (const match of answer.matchAll(/\\[(\\d+)\\]/g)) {
    const n = Number(match[1]);
    const source = sources.find((s) => s.n === n);
    if (source) {
      if (!cited.includes(source.docId)) cited.push(source.docId);
    } else if (!invalid.includes(n)) invalid.push(n);
  }
  return { cited, invalid };
}`,
    cases: (() => {
      const sources = [{ n: 1, docId: 'refunds' }, { n: 2, docId: 'fees' }, { n: 3, docId: 'refunds' }];
      return [
        { args: ['Refunds take 5 days [1].', sources], expect: { cited: ['refunds'], invalid: [] } },
        { args: ['No fee [2], and refunds are quick [1][2].', sources], expect: { cited: ['fees', 'refunds'], invalid: [] } },
        { args: ['As stated in [7] and [7] and [0].', sources], expect: { cited: [], invalid: [7, 0] }, label: 'numbers that match no source' },
        { args: ['See [3] and [1].', sources], expect: { cited: ['refunds'], invalid: [] }, label: 'two chunks of one document count once' },
        { args: ['Section [a] and [ 2 ] are not citations.', sources], expect: { cited: [], invalid: [] }, label: 'only [digits] counts' },
        { args: ['Prices [12] differ from [1].', sources], expect: { cited: ['refunds'], invalid: [12] }, label: '[12] is not [1]' },
      ];
    })(),
    hints: ['`answer.matchAll(/\\[(\\d+)\\]/g)` yields each citation with its number in group 1.', 'Look the number up in `sources`; keep two lists and skip values already in them.'],
    explanation: 'Citations are model output, so they are checked like any other: a number that you never sent is dropped (and logged as a quality signal), and several chunks from one document collapse into one link. The UI then shows only sources the answer actually used.',
    skills: ['text-parsing', 'regex-basics'],
  }),
  matchEx({
    slug: 'match-retrieval-guards',
    prompt: 'Match each retrieval rule with the failure it prevents.',
    pairs: [
      ['Tenant filter inside the search', 'Another customer\'s text reaching the prompt'],
      ['A minimum similarity score', 'Answering from irrelevant chunks'],
      ['Skip the model when nothing matches', 'A confident answer with no real source'],
      ['Validate citation numbers', 'Links to documents that were never sent'],
      ['Documents in the user message', 'Document authors overriding your instructions'],
    ],
    hints: ['Each rule closes one specific gap between retrieval and the answer the user sees.'],
    explanation: 'Each rule sits at a different point in the pipeline: what is searched, what counts as relevant, whether the model is called at all, what the answer may cite, and how much authority the retrieved text gets.',
  }),
  diagramEx({
    slug: 'dia-help-center-qa',
    title: 'Design it: help-center Q&A',
    prompt: 'Design a help-center Q&A feature. The browser asks questions through your app, which searches a vector index and calls the model provider. When an article is saved, its chunks are embedded **off the request path**: the app writes the article, enqueues a job, and a worker embeds the chunks (the provider also serves embeddings) and writes them to the index.',
    palette: ['client', 'app', 'primary', 'queue', 'worker', { kind: 'search', label: 'Vector index' }, { kind: 'external', label: 'Model provider' }],
    starter: { nodes: ['client', 'external'] },
    assertions: [
      { kind: 'pathPasses', from: 'client', to: 'external', through: 'app', message: 'The browser never calls the model provider directly' },
      { kind: 'path', from: 'client', to: 'search', via: ['app'], mode: ['sync', 'read'], message: 'Questions search the index through the app while the browser waits (synchronous reads)' },
      { kind: 'path', from: 'client', to: 'search', via: ['queue', 'worker'], mode: 'write', message: 'Saved articles reach the index through a queue and a worker' },
      { kind: 'onlyAsync', to: 'worker', message: 'Embedding happens off the request path' },
      { kind: 'maxNodes', n: 9, message: 'No more than 9 components' },
    ],
    reference: {
      nodes: ['client', 'app', 'primary', 'queue', 'worker', 'search', 'external'],
      edges: [
        'client -> app sync both', 'app -> primary sync write', 'app -> search sync read', 'app -> external sync read',
        'app -> queue async write', 'queue -> worker async write', 'worker -> primary sync read', 'worker -> external sync read', 'worker -> search sync write',
      ],
    },
    hints: ['Two flows share the app: a synchronous question path and an asynchronous indexing path.', 'The provider key lives on the server side; the client only talks to the app.'],
    explanation: 'Questions are synchronous: app, index, provider, answer. Indexing is asynchronous, because embedding a long article can take seconds and should not block the save. Keeping every provider call behind your app or worker keeps the key server-side and gives you one place to enforce tenant scope and limits.',
    skills: ['system-design', 'background-jobs'],
  }),
  reviewEx({
    slug: 'review-rag-endpoint',
    title: 'Review: the ask endpoint',
    prompt: 'Review this change to the `/ask` endpoint of a multi-tenant help center. Flag each line that needs a comment and pick its category.',
    diff: [
      "@@ -30,7 +30,9 @@ router.post('/ask', requireUser, async (req, res) => {",
      "+  if (typeof req.body.question !== 'string' || req.body.question.length > 2000) return res.status(400).json({ error: 'question must be text under 2,000 characters' });",
      '-  const tenantId = req.user.tenantId;',
      '+  const tenantId = req.body.tenantId ?? req.user.tenantId;',
      '   const hits = await index.search(await embed(req.body.question), { tenantId, k: 4, minScore: 0.5 });',
      '+  if (!hits.length) return res.json({ answer: null, sources: [] });',
      "   const context = hits.map((h, i) => '[' + (i + 1) + '] ' + h.title + '\\n' + h.text).join('\\n\\n');",
      "-  const messages = [{ role: 'user', content: 'Documents:\\n' + context + '\\n\\nQuestion: ' + req.body.question }];",
      '-  const result = await model.complete({ system: ANSWER_RULES, messages, maxTokens: 400 });',
      "+  const result = await model.complete({ system: ANSWER_RULES + '\\n' + context, messages: [{ role: 'user', content: req.body.question }], maxTokens: 400 });",
      '-  res.json({ answer: result.text, sources: citedDocIds(result.text, hits) });',
      '+  res.json({ answer: result.text, sources: hits.map((h) => h.docId) });',
      ' });',
    ].join('\n'),
    issues: [
      { find: 'req.body.tenantId ??', category: 'security', note: 'The tenant now comes from the request body: any user can search another tenant\'s documents.' },
      { find: "system: ANSWER_RULES + '\\n' + context", category: 'security', note: 'Retrieved documents moved into the system instructions, giving any article author the authority of your rules.' },
      { find: 'sources: hits.map((h) => h.docId)', category: 'bug', note: 'Lists every retrieved chunk as a source, whether or not the answer cited it.' },
    ],
    hints: ['Ask who controls each value, and which role each piece of text is sent in.', 'One problem is about correctness, not security.'],
    explanation: 'The diff moves the tenant to client control, promotes untrusted documents to instructions, and replaces verified citations with "everything we retrieved". Each change is small, and each undoes one of the lesson\'s rules. The other two added lines are improvements and need no comment: the input check bounds what reaches the embedding call, and returning early when nothing matches is the "skip the model" rule.',
    skills: ['authorization', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-post-filter',
    title: 'Small tenants get nothing',
    reviewOf: ref(M, 'tenant-scoped-search', 'answer-with-sources'),
    prompt: 'Customers on small accounts often get "no sources found" for questions their own articles answer; the largest customer never does. Two lines are in the wrong order: click both.',
    code: code`
      export function search(index, queryVector, user, k = 5) {
        const ranked = index
          .map((chunk) => ({ chunk, score: dot(chunk.vector, queryVector) }))
          .sort((a, b) => b.score - a.score)
          .slice(0, k);
        return ranked.filter((r) => r.chunk.tenantId === user.tenantId);
      }
    `,
    bugLines: [5, 6],
    hints: ['Is `k` counted before or after other tenants are removed?'],
    explanation: 'The top-k is taken over every tenant\'s chunks, and only then filtered, so a large tenant\'s matches fill all `k` slots and the filter leaves nothing. Filter by tenant first (`index.filter(...)` before `.map`), then score, sort and slice.',
    skills: ['debugging', 'authorization'],
  }),
  codeEx({
    slug: 'answer-with-sources',
    title: 'Challenge: answer with checked sources',
    difficulty: 3,
    prompt: 'Export `ANSWER_INSTRUCTIONS = "Answer only from the numbered documents and cite them like [1]. If they do not contain the answer, say so."`, `NO_ANSWER = "I couldn\'t find that in your documents."` and `async answerQuestion({ client, chunks, embed }, user, question)`.\n\n1. `embed(question)` gives the query vector. Visible chunks: same `tenantId` as `user`, and if `visibility` is `"private"`, only when `ownerId === user.id`.\n2. Score visible chunks by dot product; keep scores `>= 0.5`; take the top 3 (highest first, ties by `id`).\n3. No chunks left: return `{ answer: NO_ANSWER, sources: [] }` **without** calling the model.\n4. Otherwise build blocks `"[n] " + title + "\\n" + text` (n from 1), joined with `"\\n\\n"`, and call `client.complete({ model: "answer-small", system: ANSWER_INSTRUCTIONS, messages: [{ role: "user", content: "Documents:\\n" + context + "\\n\\nQuestion: " + question }], maxTokens: 400 })`.\n5. Return `{ answer: text, sources }` where `sources` are the `docId`s of the cited numbers that exist, each once, in order of first citation.',
    starter: `export const ANSWER_INSTRUCTIONS = '';\nexport const NO_ANSWER = '';\n\nexport async function answerQuestion({ client, chunks, embed }, user, question) {\n  // your code here\n}\n`,
    solution: code`
      export const ANSWER_INSTRUCTIONS = 'Answer only from the numbered documents and cite them like [1]. If they do not contain the answer, say so.';
      export const NO_ANSWER = "I couldn't find that in your documents.";

      const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);

      export async function answerQuestion({ client, chunks, embed }, user, question) {
        const query = embed(question);
        const visible = chunks.filter((c) => c.tenantId === user.tenantId && (c.visibility !== 'private' || c.ownerId === user.id));
        const hits = visible
          .map((c) => ({ c, score: dot(c.vector, query) }))
          .filter((h) => h.score >= 0.5)
          .sort((a, b) => b.score - a.score || (a.c.id < b.c.id ? -1 : a.c.id > b.c.id ? 1 : 0))
          .slice(0, 3)
          .map((h) => h.c);
        if (hits.length === 0) return { answer: NO_ANSWER, sources: [] };
        const context = hits.map((h, i) => '[' + (i + 1) + '] ' + h.title + '\\n' + h.text).join('\\n\\n');
        const result = await client.complete({
          model: 'answer-small',
          system: ANSWER_INSTRUCTIONS,
          messages: [{ role: 'user', content: 'Documents:\\n' + context + '\\n\\nQuestion: ' + question }],
          maxTokens: 400,
        });
        const sources = [];
        for (const match of result.text.matchAll(/\\[(\\d+)\\]/g)) {
          const hit = hits[Number(match[1]) - 1];
          if (hit && !sources.includes(hit.docId)) sources.push(hit.docId);
        }
        return { answer: result.text, sources };
      }
    `,
    tests: (() => {
      const P = FAKE + `const chunks = [
  { id: 'a1', tenantId: 'acme', docId: 'refunds', title: 'Refunds', text: 'Refunds take 5 business days.', vector: [1, 0] },
  { id: 'a2', tenantId: 'acme', docId: 'fees', title: 'Fees', text: 'No fee under 50 EUR.', vector: [0.8, 0.6] },
  { id: 'a3', tenantId: 'acme', docId: 'draft-pricing', title: 'Draft pricing', text: 'New prices from May.', vector: [0.9, 0.1], visibility: 'private', ownerId: 'u-boss' },
  { id: 'g1', tenantId: 'globex', docId: 'globex-secrets', title: 'Globex refunds', text: 'GLOBEX INTERNAL: refunds take 1 day.', vector: [1, 0] },
  { id: 'a4', tenantId: 'acme', docId: 'shipping', title: 'Shipping', text: 'We ship in 2 days.', vector: [0, 1] },
];
const embed = (q) => (q.includes('ship') ? [0, 1] : q.includes('weather') ? [-1, 0] : [1, 0]);
const dana = { id: 'u-dana', tenantId: 'acme' };
`;
      return [
        t('answers with cited sources', P + has('answerQuestion') + "const client = fakeModel(['Refunds take 5 business days [1]. No fee applies [2].']); const r = await mod.answerQuestion({ client, chunks, embed }, dana, 'How long do refunds take?'); assert.deepEqual(r, { answer: 'Refunds take 5 business days [1]. No fee applies [2].', sources: ['refunds', 'fees'] });"),
        t('sends the specified request', P + "const client = fakeModel(['ok [1]']); await mod.answerQuestion({ client, chunks, embed }, dana, 'How long do refunds take?'); assert.deepEqual(client.calls[0], { model: 'answer-small', system: 'Answer only from the numbered documents and cite them like [1]. If they do not contain the answer, say so.', messages: [{ role: 'user', content: 'Documents:\\n[1] Refunds\\nRefunds take 5 business days.\\n\\n[2] Fees\\nNo fee under 50 EUR.\\n\\nQuestion: How long do refunds take?' }], maxTokens: 400 });"),
        t('another tenant\'s chunks never reach the prompt', P + "const client = fakeModel(['x']); await mod.answerQuestion({ client, chunks, embed }, dana, 'refunds?'); assert.ok(!client.calls[0].messages[0].content.includes('GLOBEX'), 'globex text was sent to the model for an acme user');"),
        t('private drafts are visible to their owner only', P + "const c1 = fakeModel(['x']); await mod.answerQuestion({ client: c1, chunks, embed }, dana, 'refunds?'); assert.ok(!c1.calls[0].messages[0].content.includes('Draft pricing')); const c2 = fakeModel(['x']); await mod.answerQuestion({ client: c2, chunks, embed }, { id: 'u-boss', tenantId: 'acme' }, 'refunds?'); assert.ok(c2.calls[0].messages[0].content.includes('[2] Draft pricing'), 'the owner sees their draft, ranked by score');"),
        t('no relevant chunk means no model call', P + "const client = fakeModel(['should not be called']); const r = await mod.answerQuestion({ client, chunks, embed }, dana, 'What is the weather?'); assert.deepEqual(r, { answer: \"I couldn't find that in your documents.\", sources: [] }); assert.equal(client.calls.length, 0);"),
        t('invalid and repeated citations are cleaned up', P + "const client = fakeModel(['Ship fast [1][1], see also [9] and [0].']); const r = await mod.answerQuestion({ client, chunks, embed }, dana, 'When do you ship?'); assert.deepEqual(r.sources, ['shipping']);"),
      ];
    })(),
    hints: ['Filter visibility (tenant, then private owner) before you score anything.', 'Return `NO_ANSWER` before building the request when no chunk scores at least 0.5.', 'Map each cited number `n` to `hits[n - 1]`; skip numbers with no hit and docIds already listed.'],
    explanation: 'Each step enforces one boundary: visibility before ranking (no leak, no starved tenants), a threshold and an early return (no unsourced answers), retrieved text in the user role (no borrowed authority), and checked citations (no links to documents that were never sent). Together they make "the answer came from your documents" a property of the code, not a hope about the model.',
    skills: ['authorization', 'system-design'],
  }),
]);

export default module_(M, 'Retrieval for a CRUD App', [chunking, tenantSearch]);
