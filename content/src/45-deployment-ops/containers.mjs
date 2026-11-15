import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, CLOCK } from './_ops.mjs';

const M = 'containers';

const PARSE = code`
  function parseDockerfile(text) {
    const out = [];
    let parts = null;
    let start = 0;
    const push = () => {
      const joined = parts.filter(Boolean).join(' ');
      const m = joined.match(/^(\\S+)\\s*(.*)$/);
      out.push({ op: m[1].toUpperCase(), args: m[2].trim(), line: start });
      parts = null;
    };
    text.split('\\n').forEach((raw, i) => {
      let line = raw.trim();
      if (line === '' || line.startsWith('#')) return;
      const cont = line.endsWith('\\\\');
      if (cont) line = line.slice(0, -1).trim();
      if (parts === null) {
        parts = [];
        start = i + 1;
      }
      parts.push(line);
      if (!cont) push();
    });
    if (parts !== null) push();
    return out;
  }
`;

const MATCH = code`
  function matchCopySources(sources, files) {
    const found = new Set();
    for (const raw of sources) {
      const src = raw.replace(/^\\.\\//, '').replace(/\\/+$/, '');
      for (const f of files) {
        if (src === '.' || src === '' || f === src || f.startsWith(src + '/')) found.add(f);
      }
    }
    return [...found].sort();
  }
`;

const KEYS = code`
  const sha = (s) => createHash('sha256').update(s).digest('hex');

  function copySources(op, args) {
    if (op !== 'COPY' && op !== 'ADD') return null;
    const tokens = args.split(/\\s+/);
    if (tokens.some((tok) => tok.startsWith('--from'))) return null;
    return tokens.filter((tok) => !tok.startsWith('--')).slice(0, -1);
  }

  function layerKeys(instructions, files) {
    const keys = [];
    let parent = '';
    for (const { op, args } of instructions) {
      let material = parent + '\\n' + op + ' ' + args;
      const sources = copySources(op, args);
      if (sources) {
        for (const p of matchCopySources(sources, Object.keys(files))) material += '\\n' + p + '\\0' + files[p];
      }
      parent = sha(material).slice(0, 16);
      keys.push(parent);
    }
    return keys;
  }
`;

// ---------- Lesson 1: Dockerfile layers and the build cache ----------

const layers = lesson('dockerfile-layers', 'Dockerfile layers and the build cache', `
## An image is a stack of layers

A Dockerfile is a list of instructions. \`FROM\` picks a base image. \`RUN\` executes a command, \`COPY\` adds files from the build context, and \`WORKDIR\`, \`ENV\`, \`USER\`, and \`CMD\` set metadata. Each instruction produces a **layer**: the change it made on top of everything before it. The image is the stack.

Builds are slow mostly because of a few steps, such as \`npm ci\` downloading hundreds of packages. Docker avoids repeating them with a **layer cache**. Before running an instruction it computes a cache key from:

1. the key of the layer below (the parent),
2. the instruction text itself, and
3. for \`COPY\` and \`ADD\`, a checksum of the files being copied.

If the key is in the cache, the stored layer is reused. Because every key includes its parent, **one miss invalidates every later step**. That single rule explains almost all Dockerfile ordering advice: put things that change rarely near the top and things that change often near the bottom.

### Worked example: why order matters

\`\`\`dockerfile
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
CMD ["node", "server.js"]
\`\`\`

You edit \`server.js\`. Steps 1–2 hit (same text, same parent). Step 3 copies only the manifests, and their checksum is unchanged, so it hits. Step 4 has the same text and parent, so it hits too: no reinstall. Step 5 copies everything; \`server.js\` changed, so it misses, and step 6 misses because its parent changed. The rebuild takes seconds. If \`COPY . .\` came before \`npm ci\`, any source edit would invalidate the install.

In this lesson you model the cache in plain JavaScript: parse Dockerfile text, compute chained keys with \`node:crypto\`, and report which steps rebuild. No real Docker is involved.

### Common mistakes

- \`COPY . .\` before installing dependencies, so every code change reinstalls everything.
- Assuming \`RUN apt-get update\` reruns each build. It is cached like any step until something above it changes.
- Forgetting that the instruction **text** is part of the key: reformatting a \`RUN\` line busts the cache for it and everything below.
`, [
  quiz({
    slug: 'quiz-which-steps-rebuild',
    prompt: 'The Dockerfile is `FROM node:22-slim` / `WORKDIR /app` / `COPY . .` / `RUN npm ci` / `CMD ["node", "server.js"]`. You change one line in `src/app.js` and rebuild. Which steps run again instead of hitting the cache?',
    options: [
      '`COPY . .`, `RUN npm ci`, and `CMD`',
      'Only `COPY . .`',
      'Every step, starting again from `FROM`',
      'Only `RUN npm ci`',
    ],
    answer: 0,
    hints: ['Which step is the first to see the changed file?', 'What happens to every step after a miss?'],
    explanation: '`COPY . .` copies the changed file, so its checksum and key change. Every later key includes its parent, so `RUN npm ci` and `CMD` miss too, and the full install runs again even though no dependency changed.',
    skills: ['deployment', 'caching'],
  }),
  flashcard({
    slug: 'card-layer-cache-rule',
    front: 'What three things decide whether a Dockerfile step can reuse a cached layer?',
    back: 'The parent layer\'s key, the exact instruction text, and (for `COPY`/`ADD`) a checksum of the copied files. If any of them changed, the step and every step after it rebuild.',
    explanation: 'Because keys chain through parents, a miss always cascades to the end of the stage.',
    skills: ['caching'],
  }),
  stepsEx({
    slug: 'worked-reorder-dockerfile',
    title: 'Reordering a Dockerfile for the cache',
    prompt: 'A team complains that every build takes four minutes. Follow the fix.',
    steps: [
      { text: 'Current file: `FROM node:22-slim`, `WORKDIR /app`, `COPY . .`, `RUN npm ci`, `CMD [...]`. Profiling shows `npm ci` takes 3 min 40 s; everything else takes seconds. Most commits change only files in `src/`.',
        question: 'Why does `npm ci` rerun on a commit that only touched `src/`?', options: ['`COPY . .` above it saw a changed file, so its key changed', '`RUN` steps are never cached', 'The base image is pulled again on every build, which resets the cache'], answer: 0 },
      { text: 'The `COPY . .` key includes a checksum of every file, so any edit changes it, and `npm ci` inherits the miss. The install only really depends on two files: `package.json` and `package-lock.json`.',
        question: 'What should be copied before `RUN npm ci`?', options: ['Only package.json and package-lock.json', 'The src directory', 'Nothing; run npm ci first'], answer: 0 },
      { text: 'New order: `COPY package.json package-lock.json ./`, then `RUN npm ci`, then `COPY . .`. Now the install step\'s parent depends only on the manifests.',
        question: 'A later commit adds a new dependency. Which is the first step to miss?', options: ['COPY package.json package-lock.json ./', 'COPY . .', 'RUN npm ci'], answer: 0 },
      { text: 'Adding a dependency changes both manifests, so the manifest `COPY` misses first, `npm ci` reruns (correctly), and everything below rebuilds. Source-only commits now skip the install and build in about 20 seconds.' },
    ],
    hints: ['Find the first step whose inputs changed.'],
    explanation: 'Order Dockerfile steps by how often their inputs change. Copying exactly the files a slow step depends on, right before that step, keeps its cache key stable across unrelated edits.',
    skills: ['deployment', 'caching'],
  }),
  fnEx({
    slug: 'parse-dockerfile',
    title: 'Parse a Dockerfile',
    prompt:
      'Export `parseDockerfile(text)` returning `[{ op, args, line }]`:\n\n' +
      '- Skip blank lines and comment lines (first non-space character is `#`).\n' +
      '- A line ending in a backslash continues on the next line. Join the trimmed pieces with single spaces (dropping the backslash). Comment and blank lines inside a continuation are skipped.\n' +
      '- `op` is the first word uppercased, `args` is the rest trimmed, and `line` is the 1-based line number where the instruction **started**.',
    fn: 'parseDockerfile',
    cases: [
      { args: ['FROM node:22-slim\nWORKDIR /app\n\n# deps first\nCOPY package.json ./\nRUN npm ci'],
        expect: [{ op: 'FROM', args: 'node:22-slim', line: 1 }, { op: 'WORKDIR', args: '/app', line: 2 }, { op: 'COPY', args: 'package.json ./', line: 5 }, { op: 'RUN', args: 'npm ci', line: 6 }] },
      { args: ['FROM alpine:3.20\nRUN apk add --no-cache \\\n    curl \\\n    git\ncmd ["sh"]'],
        expect: [{ op: 'FROM', args: 'alpine:3.20', line: 1 }, { op: 'RUN', args: 'apk add --no-cache curl git', line: 2 }, { op: 'CMD', args: '["sh"]', line: 5 }] },
      { args: ['  # only a comment\n\n'], expect: [] },
      { args: ['FROM scratch\nRUN a \\\n  # note\n  b'], expect: [{ op: 'FROM', args: 'scratch', line: 1 }, { op: 'RUN', args: 'a b', line: 2 }] },
    ],
    starter: S('parseDockerfile(text)'),
    solution: PARSE.replace('function parseDockerfile', 'export function parseDockerfile'),
    hints: ['Keep an array of pieces for the instruction in progress and remember its starting line.', 'An instruction is finished when a piece does not end with a backslash.', 'A regex like `/^(\\S+)\\s*(.*)$/` splits the op from the args.'],
    explanation: 'Line numbers matter because every later tool (cache reports, linters) points back at the line a person must edit. Continuations are common in `RUN` steps that install several packages, so a parser that ignored them would misreport the whole file.',
    skills: ['deployment'],
  }),
  fnEx({
    slug: 'match-copy-sources',
    title: 'Which files does a COPY include?',
    difficulty: 1,
    prompt:
      'Export `matchCopySources(sources, files)` returning the sorted, de-duplicated list of paths in `files` that any source matches. Normalize each source by removing a leading `./` and trailing slashes. Then a source matches a file when:\n\n' +
      '- the source is `.` (or empty after normalizing): every file,\n' +
      '- it equals the file path, or\n' +
      '- it names a directory the file is inside (`src` matches `src/app.js`, but not `srcmap.js`).',
    fn: 'matchCopySources',
    cases: [
      { args: [['package.json', 'package-lock.json'], ['src/app.js', 'package.json', 'package-lock.json', 'README.md']], expect: ['package-lock.json', 'package.json'] },
      { args: [['.'], ['b.js', 'a.js']], expect: ['a.js', 'b.js'] },
      { args: [['./src/'], ['src/app.js', 'src/lib/db.js', 'srcmap.js', 'test/app.test.js']], expect: ['src/app.js', 'src/lib/db.js'] },
      { args: [['src', 'src/app.js'], ['src/app.js']], expect: ['src/app.js'] },
      { args: [['missing.txt'], ['a.js']], expect: [] },
    ],
    starter: S('matchCopySources(sources, files)'),
    solution: MATCH.replace('function matchCopySources', 'export function matchCopySources'),
    hints: ['Check `f.startsWith(src + "/")` for directories so `src` does not match `srcmap.js`.', 'A `Set` removes duplicates when two sources match the same file.'],
    explanation: 'The cache checksum for a `COPY` covers exactly the files it matches. Knowing that set precisely is what lets you predict that editing `README.md` does not affect a `COPY package.json ./` step.',
  }),
  codeEx({
    slug: 'layer-keys',
    title: 'Chained layer cache keys',
    prompt:
      'Export `layerKeys(instructions, files)` where `instructions` is `[{ op, args }]` and `files` maps context paths to contents. Return one key per instruction using sha256 hex from `node:crypto`:\n\n' +
      '1. Start with `parent = ""`.\n' +
      '2. `material = parent + "\\n" + op + " " + args`.\n' +
      '3. For `COPY`/`ADD` **without** a `--from` flag, the sources are the argument tokens (split on whitespace) that do not start with `--`, minus the last token (the destination). For each matched file (rules from the previous exercise, sorted) append `"\\n" + path + "\\0" + content`.\n' +
      '4. The key is the first 16 hex characters of sha256(material). It becomes the next `parent`.',
    starter: S('layerKeys(instructions, files)', "import { createHash } from 'node:crypto';"),
    solution: "import { createHash } from 'node:crypto';\n\n" + MATCH + '\n\n' + KEYS.replace('function layerKeys', 'export function layerKeys'),
    tests: [
      t('follows the key recipe exactly', `${has('layerKeys')}
        const { createHash } = await import('node:crypto');
        const sha = (s) => createHash('sha256').update(s).digest('hex');
        const files = { 'package.json': '{}', 'app.js': 'x' };
        const keys = mod.layerKeys([{ op: 'FROM', args: 'node:22' }, { op: 'COPY', args: 'package.json ./' }], files);
        const k0 = sha('\\nFROM node:22').slice(0, 16);
        const k1 = sha(k0 + '\\nCOPY package.json ./\\npackage.json\\0{}').slice(0, 16);
        assert.deepStrictEqual(keys, [k0, k1]);`),
      t('a source edit invalidates the COPY that sees it and everything after', `${has('layerKeys')}
        const steps = [{ op: 'FROM', args: 'node:22-slim' }, { op: 'WORKDIR', args: '/app' }, { op: 'COPY', args: 'package.json package-lock.json ./' }, { op: 'RUN', args: 'npm ci' }, { op: 'COPY', args: '. .' }, { op: 'CMD', args: '["node","server.js"]' }];
        const v1 = { 'package.json': '{"a":1}', 'package-lock.json': 'L1', 'server.js': 'v1' };
        const v2 = { ...v1, 'server.js': 'v2' };
        const a = mod.layerKeys(steps, v1), b = mod.layerKeys(steps, v2);
        assert.equal(a.length, 6);
        assert.deepStrictEqual(a.slice(0, 4), b.slice(0, 4), 'manifest COPY and npm ci keep their keys');
        assert.ok(a[4] !== b[4] && a[5] !== b[5], 'COPY . . and everything after change');
        assert.deepStrictEqual(mod.layerKeys(steps, v1), a, 'deterministic');`),
      t('instruction text and parents matter; --from copies ignore the context', `${has('layerKeys')}
        const f = { 'a.txt': '1' };
        const a = mod.layerKeys([{ op: 'FROM', args: 'alpine' }, { op: 'RUN', args: 'make' }], f);
        const b = mod.layerKeys([{ op: 'FROM', args: 'alpine:3.20' }, { op: 'RUN', args: 'make' }], f);
        assert.notEqual(a[1], b[1], 'same RUN text, different parent');
        const c = mod.layerKeys([{ op: 'FROM', args: 'alpine' }, { op: 'RUN', args: 'make ' }], f);
        assert.notEqual(a[1], c[1], 'instruction text is part of the key');
        const s = [{ op: 'FROM', args: 'alpine' }, { op: 'COPY', args: '--from=build /out .' }];
        assert.deepStrictEqual(mod.layerKeys(s, { 'x': '1' }), mod.layerKeys(s, { 'x': '2' }));
        assert.match(a[0], /^[0-9a-f]{16}$/);`),
    ],
    hints: ['Reuse your source-matching function.', 'Build the material string, hash it, slice to 16 characters, and carry the result forward as the parent.'],
    explanation: 'Chaining each key through its parent is what makes one miss cascade, and including file checksums only for the files a `COPY` matches is what lets well-ordered Dockerfiles skip expensive steps. This is a simplified but faithful model of how BuildKit decides on reuse.',
    skills: ['deployment', 'caching'],
  }),
  fnEx({
    slug: 'first-cache-miss',
    title: 'Where does the rebuild start?',
    difficulty: 1,
    prompt:
      'Export `firstCacheMiss(previousKeys, nextKeys)`: the index of the first position where the two key lists differ, or where `nextKeys` has a key that `previousKeys` lacks. Return `-1` if `nextKeys` is fully cached (every key matches by position).',
    fn: 'firstCacheMiss',
    cases: [
      { args: [['a', 'b', 'c', 'd'], ['a', 'b', 'x', 'y']], expect: 2 },
      { args: [['a', 'b'], ['a', 'b']], expect: -1 },
      { args: [['a', 'b'], ['a', 'b', 'c']], expect: 2 },
      { args: [['a', 'b', 'c'], ['a', 'b']], expect: -1 },
      { args: [[], ['a']], expect: 0 },
    ],
    starter: S('firstCacheMiss(previousKeys, nextKeys)'),
    solution: code`
      export function firstCacheMiss(previousKeys, nextKeys) {
        for (let i = 0; i < nextKeys.length; i++) {
          if (previousKeys[i] !== nextKeys[i]) return i;
        }
        return -1;
      }
    `,
    hints: ['Loop over `nextKeys`; a missing previous key is `undefined`, which never equals a real key.'],
    explanation: 'Because keys chain, the first difference is the only one that matters: everything after it rebuilds. A shorter new Dockerfile is fully cached, since every step it still has matches.',
    skills: ['caching'],
  }),
  fnEx({
    slug: 'rebuild-cost',
    title: 'What will the rebuild cost?',
    prompt:
      'Export `rebuildCost(steps, firstMiss)`. `steps` is `[{ instruction, seconds }]` and `firstMiss` is an index or `-1`. Every step from `firstMiss` onward runs; earlier steps are cache hits and cost nothing. Return `{ rebuilt, seconds, slowest }`, where `rebuilt` is the number of steps that run, `seconds` their total, and `slowest` the `instruction` of the most expensive step that runs (the first one on ties), or `null`.',
    fn: 'rebuildCost',
    cases: [
      { args: [[{ instruction: 'FROM node:22', seconds: 1 }, { instruction: 'COPY . .', seconds: 2 }, { instruction: 'RUN npm ci', seconds: 220 }, { instruction: 'CMD', seconds: 0 }], 1], expect: { rebuilt: 3, seconds: 222, slowest: 'RUN npm ci' } },
      { args: [[{ instruction: 'FROM node:22', seconds: 1 }, { instruction: 'RUN npm ci', seconds: 220 }, { instruction: 'COPY . .', seconds: 2 }], 2], expect: { rebuilt: 1, seconds: 2, slowest: 'COPY . .' } },
      { args: [[{ instruction: 'FROM x', seconds: 1 }], -1], expect: { rebuilt: 0, seconds: 0, slowest: null } },
      { args: [[{ instruction: 'RUN a', seconds: 5 }, { instruction: 'RUN b', seconds: 5 }], 0], expect: { rebuilt: 2, seconds: 10, slowest: 'RUN a' } },
    ],
    starter: S('rebuildCost(steps, firstMiss)'),
    solution: code`
      export function rebuildCost(steps, firstMiss) {
        const run = firstMiss < 0 ? [] : steps.slice(firstMiss);
        let slowest = null;
        let max = -1;
        for (const s of run) {
          if (s.seconds > max) {
            max = s.seconds;
            slowest = s.instruction;
          }
        }
        return { rebuilt: run.length, seconds: run.reduce((sum, s) => sum + s.seconds, 0), slowest };
      }
    `,
    hints: ['`steps.slice(firstMiss)` gives the steps that run.', 'Use `>` (not `>=`) so the first of equal steps wins.'],
    explanation: 'Putting numbers on a rebuild shows where reordering pays off. In the first case one source edit costs 222 seconds because the install sits below the full copy; in the second, the same edit costs 2 seconds.',
    skills: ['caching'],
  }),
  parsonsEx({
    slug: 'parsons-node-dockerfile',
    title: 'A cache-friendly Node Dockerfile',
    prompt: 'Arrange the lines into a Dockerfile for a Node service. Paths are relative to `/app`, dependencies install reproducibly from the lockfile, and source edits must not reinstall dependencies.',
    lines: [
      'FROM node:22-slim',
      'WORKDIR /app',
      'COPY package.json package-lock.json ./',
      'RUN npm ci --omit=dev',
      'COPY . .',
      'CMD ["node", "server.js"]',
    ],
    distractors: ['RUN npm install'],
    hints: ['Which files does the install step actually need?', '`npm ci` installs exactly what the lockfile says.'],
    explanation: 'The base image comes first and the start command last. Copying only the manifests before `npm ci` keeps the install cached across source edits, and `COPY . .` comes after. `npm install` (the distractor) can update the lockfile and pick newer versions, so builds stop being reproducible.',
    skills: ['deployment', 'caching'],
  }),
  spotEx({
    slug: 'spot-copy-before-install',
    title: 'Every commit reinstalls everything',
    prompt: 'Builds take four minutes even when a commit only fixes a typo in `routes/home.js`. The log shows `RUN npm ci --omit=dev` executing every time instead of `CACHED`. Click the line that causes it.',
    code: code`
      FROM node:22-slim
      WORKDIR /app
      COPY . .
      RUN npm ci --omit=dev
      EXPOSE 3000
      CMD ["node", "server.js"]`,
    bugLines: [3],
    hints: ['Which step copies the file that changed, and what comes after it?'],
    explanation: '`COPY . .` copies every source file before the install, so any edit changes its checksum and invalidates `npm ci`. Copy `package.json` and `package-lock.json` first, run the install, then `COPY . .` afterwards.',
    skills: ['debugging', 'caching'],
  }),
  fillEx({
    slug: 'fill-dockerfile-cache',
    title: 'Complete the cache-friendly Dockerfile',
    prompt: 'Fill the blanks so dependencies install from the lockfile and stay cached across source edits.',
    template: 'FROM node:22-slim\nWORKDIR /app\n___ package.json package-lock.json ./\nRUN npm ___ --omit=dev\nCOPY ___ .\nCMD ["node", "server.js"]',
    blanks: [['COPY'], ['ci'], ['.']],
    hints: ['The first blank adds files from the build context.', 'Which npm command installs exactly what the lockfile says?'],
    explanation: '`COPY` brings in only the manifests, `npm ci` installs exactly the locked versions, and `COPY . .` adds the source last so edits there never invalidate the install.',
    skills: ['caching'],
  }),
  codeEx({
    slug: 'simulate-build',
    title: 'Challenge: simulate a cached build',
    difficulty: 3,
    prompt:
      'Combine the lesson into `simulateBuild(text, files, cache)`:\n\n' +
      '- Parse `text` with the `parseDockerfile` rules (comments, blank lines, continuations, start line numbers).\n' +
      '- Compute chained keys with the `layerKeys` rules (sha256 from `node:crypto`, 16 hex characters, file checksums for context `COPY`/`ADD`).\n' +
      '- `cache` is a `Set` of keys from earlier builds. A step is `cached` when its key is in the set.\n\n' +
      'Return `{ steps, rebuilt, cache }`: `steps` is `[{ line, instruction, cached }]` with `instruction` as `"OP args"`, `rebuilt` counts uncached steps, and `cache` is a **new** `Set` containing the old keys plus every key from this build. Do not modify the `cache` you were given.',
    starter: S('simulateBuild(text, files, cache)', "import { createHash } from 'node:crypto';"),
    solution: "import { createHash } from 'node:crypto';\n\n" + PARSE + '\n\n' + MATCH + '\n\n' + KEYS + '\n\n' + code`
      export function simulateBuild(text, files, cache) {
        const instructions = parseDockerfile(text);
        const keys = layerKeys(instructions, files);
        const next = new Set(cache);
        const steps = instructions.map((ins, i) => {
          const cached = cache.has(keys[i]);
          next.add(keys[i]);
          return { line: ins.line, instruction: ins.op + ' ' + ins.args, cached };
        });
        return { steps, rebuilt: steps.filter((s) => !s.cached).length, cache: next };
      }
    `,
    tests: [
      t('first build misses, identical rebuild hits', `${has('simulateBuild')}
        const text = 'FROM node:22-slim\\nWORKDIR /app\\n# deps\\nCOPY package.json package-lock.json ./\\nRUN npm ci \\\\\\n  --omit=dev\\nCOPY . .\\nCMD ["node", "server.js"]';
        const files = { 'package.json': '{}', 'package-lock.json': 'L', 'server.js': 'v1' };
        const empty = new Set();
        const first = mod.simulateBuild(text, files, empty);
        assert.equal(empty.size, 0, 'do not modify the input cache');
        assert.deepStrictEqual(first.steps.map((s) => [s.line, s.instruction]), [[1, 'FROM node:22-slim'], [2, 'WORKDIR /app'], [4, 'COPY package.json package-lock.json ./'], [5, 'RUN npm ci --omit=dev'], [7, 'COPY . .'], [8, 'CMD ["node", "server.js"]']]);
        assert.equal(first.rebuilt, 6);
        assert.ok(first.cache instanceof Set && first.cache.size === 6);
        const second = mod.simulateBuild(text, files, first.cache);
        assert.equal(second.rebuilt, 0);
        assert.ok(second.steps.every((s) => s.cached));`),
      t('a source edit rebuilds from the full COPY', `${has('simulateBuild')}
        const text = 'FROM node:22-slim\\nWORKDIR /app\\nCOPY package.json package-lock.json ./\\nRUN npm ci\\nCOPY . .\\nCMD ["node", "server.js"]';
        const files = { 'package.json': '{}', 'package-lock.json': 'L', 'server.js': 'v1' };
        const { cache } = mod.simulateBuild(text, files, new Set());
        const edit = mod.simulateBuild(text, { ...files, 'server.js': 'v2' }, cache);
        assert.deepStrictEqual(edit.steps.map((s) => s.cached), [true, true, true, true, false, false]);
        assert.equal(edit.rebuilt, 2);
        const dep = mod.simulateBuild(text, { ...files, 'package-lock.json': 'L2' }, edit.cache);
        assert.deepStrictEqual(dep.steps.map((s) => s.cached), [true, true, false, false, false, false]);
        const back = mod.simulateBuild(text, files, dep.cache);
        assert.equal(back.rebuilt, 0, 'switching back to the original files hits the old layers');`),
      t("a second build reuses the returned cache; a changed file busts later steps", "const text = 'FROM node:22\\nCOPY package.json ./\\nRUN npm ci'; const files = { 'package.json': '{}' }; const empty = new Set(); const first = mod.simulateBuild(text, files, empty); assert.equal(empty.size, 0, 'do not mutate the cache argument'); assert.equal(first.rebuilt, 3); const second = mod.simulateBuild(text, files, first.cache); assert.equal(second.rebuilt, 0); assert.deepStrictEqual(second.steps.map((s) => s.cached), [true, true, true]); const third = mod.simulateBuild(text, { 'package.json': '{\"a\":1}' }, first.cache); assert.deepStrictEqual(third.steps.map((s) => s.cached), [true, false, false]); assert.equal(third.rebuilt, 2);"),
    ],
    hints: ['Reuse the parser, the source matcher, and the key function as private helpers.', 'Copy the cache with `new Set(cache)` before adding keys.'],
    explanation: 'This is the whole cache model in one function: text becomes instructions, instructions plus file contents become chained keys, and keys are looked up in a content-addressed store. Notice the last test: going back to the old files hits the old layers, because the cache stores layers by key, not "the previous build".',
    skills: ['deployment', 'caching'],
  }),
  fnEx({
    slug: 'wasted-rebuilds',
    title: 'Which RUN steps does an edit waste?',
    reviewOf: ref(M, 'dockerfile-layers', 'simulate-build'),
    prompt:
      'Export `wastedRebuilds(instructions, changedFiles)`. `instructions` is `[{ op, args }]`. Find the first `COPY`/`ADD` without `--from` whose sources (all tokens except flags and the last one) match any changed file, using the directory rules from earlier. Return the `args` of every `RUN` step **after** it, in order. If no copy matches, return `[]`.',
    fn: 'wastedRebuilds',
    cases: [
      { args: [[{ op: 'FROM', args: 'node:22' }, { op: 'COPY', args: '. .' }, { op: 'RUN', args: 'npm ci' }, { op: 'RUN', args: 'npm run build' }], ['src/app.js']], expect: ['npm ci', 'npm run build'] },
      { args: [[{ op: 'FROM', args: 'node:22' }, { op: 'COPY', args: 'package.json package-lock.json ./' }, { op: 'RUN', args: 'npm ci' }, { op: 'COPY', args: 'src ./src' }, { op: 'RUN', args: 'npm run build' }], ['src/app.js']], expect: ['npm run build'] },
      { args: [[{ op: 'FROM', args: 'node:22' }, { op: 'COPY', args: 'package.json ./' }, { op: 'RUN', args: 'npm ci' }], ['README.md']], expect: [] },
      { args: [[{ op: 'COPY', args: '--chown=node:node package.json ./' }, { op: 'RUN', args: 'npm ci' }, { op: 'COPY', args: '--from=build /out ./out' }, { op: 'RUN', args: 'ls' }], ['package.json']], expect: ['npm ci', 'ls'] },
    ],
    starter: S('wastedRebuilds(instructions, changedFiles)'),
    solution: code`
      function matches(src, file) {
        const s = src.replace(/^\\.\\//, '').replace(/\\/+$/, '');
        return s === '.' || s === '' || file === s || file.startsWith(s + '/');
      }

      export function wastedRebuilds(instructions, changedFiles) {
        const start = instructions.findIndex(({ op, args }) => {
          if (op !== 'COPY' && op !== 'ADD') return false;
          const tokens = args.split(/\\s+/);
          if (tokens.some((tok) => tok.startsWith('--from'))) return false;
          const sources = tokens.filter((tok) => !tok.startsWith('--')).slice(0, -1);
          return sources.some((src) => changedFiles.some((f) => matches(src, f)));
        });
        if (start < 0) return [];
        return instructions.slice(start + 1).filter((ins) => ins.op === 'RUN').map((ins) => ins.args);
      }
    `,
    hints: ['`findIndex` locates the first copy that sees a changed file.', 'Flags such as `--chown=...` are not sources.'],
    explanation: 'This turns the cache model into a review tool: given a typical change, it lists the expensive steps you pay for. If a source-only change lists `npm ci`, the Dockerfile needs reordering.',
    skills: ['caching'],
  }),
]);

// ---------- Lesson 2: small images and well-behaved containers ----------

const runtime = lesson('images-runtime', 'Small images and well-behaved containers', `
## What goes into the final image

Building an app usually needs more than running it: compilers, TypeScript, test tools, dev dependencies. A **multi-stage build** uses one stage to build and a second, clean stage that copies in only the results:

\`\`\`dockerfile
FROM node:22 AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
COPY --from=build /src/dist ./dist
COPY --from=build /src/package.json .
RUN npm ci --omit=dev
USER node
CMD ["node", "dist/server.js"]
\`\`\`

The final image is the last stage only. The 900 MB build stage, with its source and dev dependencies, never ships. Smaller images pull faster during deploys and contain fewer packages with vulnerabilities. A \`.dockerignore\` file keeps \`node_modules\`, \`.git\`, and local secrets out of the build context in the first place.

Other habits of a well-behaved image: pin base images to a version instead of \`latest\`, run as a non-root \`USER\`, and keep secrets out of \`ENV\` (they are stored in the image for anyone to read).

## Stopping gracefully

When a platform replaces a container, it sends **SIGTERM**, waits a **grace period** (often 10 to 30 seconds), then sends **SIGKILL**, which cannot be caught. A graceful process uses the grace period:

1. Stop accepting new work (fail readiness, close the listener).
2. Let in-flight requests finish.
3. Close resources such as database pools.
4. Exit with code 0.

Requests still running at the deadline are cut off, and the exit code becomes 137 (128 + signal 9). In this lesson you model images, ignore files, and shutdown timelines as plain data with a fake clock.

### Common mistakes

- Closing the database before in-flight requests drain, so the last requests fail.
- Ignoring SIGTERM entirely, so every deploy kills requests after the grace period.
- Shipping the build stage: dev dependencies, compilers, and source in production.
- \`ENV DB_PASSWORD=...\` in a Dockerfile. Anyone who can pull the image can read it.
`, [
  quiz({
    slug: 'quiz-multi-stage',
    prompt: 'What is the main benefit of a multi-stage Docker build?',
    options: [
      'The final image contains only what is needed to run, not compilers, sources, or dev dependencies',
      'Each stage runs on a different machine, so builds finish faster',
      'The final image includes every stage, so you can debug the build later from inside the container',
      'It lets the container run several processes at once',
    ],
    answer: 0,
    hints: ['Which stage becomes the image you ship?'],
    explanation: 'Only the last stage becomes the image. Earlier stages exist to produce artifacts that are copied across with `COPY --from`, so build tools stay out of production. Smaller images deploy faster and have less to patch.',
  }),
  outputEx({
    slug: 'output-shutdown-timeline',
    prompt: 'A container gets SIGTERM at t=1000 ms with a 5000 ms grace period. Predict what this simulation prints.',
    code: code`
      const inflight = [
        { id: 'r1', doneAt: 400 },
        { id: 'r2', doneAt: 1200 },
        { id: 'r3', doneAt: 9000 },
      ];
      const termAt = 1000;
      const grace = 5000;
      console.log('t=' + termAt + ' SIGTERM: stop accepting');
      for (const r of inflight) {
        if (r.doneAt <= termAt) continue;
        if (r.doneAt <= termAt + grace) console.log(r.id + ' finished at t=' + r.doneAt);
        else console.log(r.id + ' killed at t=' + (termAt + grace));
      }
    `,
    hints: ['The deadline is termAt + grace.', 'r1 was already finished before the signal.'],
    explanation: 'r1 completed before the signal, so it is skipped. r2 finishes well inside the grace period. r3 would need until t=9000, but SIGKILL arrives at t=6000, so it is cut off. Long requests are why grace periods must be longer than your slowest normal request.',
  }),
  flashcard({
    slug: 'card-sigterm-sigkill',
    front: 'What is the difference between SIGTERM and SIGKILL when a container is stopped?',
    back: '**SIGTERM** asks the process to stop and can be handled: drain requests, close resources, exit. After the grace period the platform sends **SIGKILL**, which cannot be caught and ends the process immediately (exit code 137).',
    explanation: 'The grace period between the two signals is your window for a clean shutdown.',
    skills: ['reliability'],
  }),
  stepsEx({
    slug: 'worked-multi-stage',
    title: 'Shrinking an image with stages',
    prompt: 'Trace a single-stage TypeScript image to a two-stage one.',
    steps: [
      { text: 'Single stage: `FROM node:22`, copy everything, `npm ci`, `npm run build`, run `node dist/server.js`. The image is 1.1 GB: the 1 GB base, 150 MB of dev dependencies (TypeScript, test tools), sources, and 2 MB of compiled output.',
        question: 'Which of these does the running server actually need?', options: ['dist/ and production dependencies', 'TypeScript and the test runner, for debugging', 'The src/ folder'], answer: 0 },
      { text: 'At runtime only the compiled `dist/` folder and production dependencies (about 30 MB) are used. Stage 1 (`AS build`) keeps doing the build. Stage 2 starts `FROM node:22-slim` (about 200 MB).',
        question: 'How does stage 2 get the compiled code?', options: ['COPY --from=build /src/dist ./dist', 'It runs npm run build again', 'It mounts stage 1 as a volume'], answer: 0 },
      { text: '`COPY --from=build` copies files out of the earlier stage\'s file system. Stage 2 then runs `npm ci --omit=dev` to get only production dependencies.',
        question: 'Roughly how big is the final image now?', options: ['About 230 MB', 'About 1.1 GB', 'About 2 MB'], answer: 0 },
      { text: 'Final image: 200 MB slim base + 30 MB production dependencies + 2 MB dist, about 230 MB. The build stage is discarded. Deploys pull a fifth of the data, and TypeScript and test tools are no longer in production.' },
    ],
    hints: ['Separate what building needs from what running needs.'],
    explanation: 'The question that drives multi-stage builds is always "what does the running process need?" Everything else stays in an earlier stage.',
  }),
  fnEx({
    slug: 'image-size',
    title: 'Size of a multi-stage image',
    difficulty: 1,
    reviewOf: ref(M, 'images-runtime', 'final-image-files'),
    prompt:
      'Export `imageSize(stages, target, baseSizes)`. Each stage is `{ name, from, layers, copyFrom }`: `from` is either an earlier stage\'s `name` or a base image found in `baseSizes` (MB). `layers` is a list of MB added by its own steps, and `copyFrom` (optional) is `[{ stage, mb }]` for files copied out of other stages. A stage\'s size is the size of what it starts from, plus its layers, plus what it copies. Return the size of the `target` stage.',
    fn: 'imageSize',
    cases: [
      { args: [[{ name: 'build', from: 'node:22', layers: [150, 40, 2] }, { name: 'runtime', from: 'node:22-slim', layers: [30], copyFrom: [{ stage: 'build', mb: 2 }] }], 'runtime', { 'node:22': 1000, 'node:22-slim': 200 }], expect: 232 },
      { args: [[{ name: 'build', from: 'node:22', layers: [150, 40, 2] }, { name: 'runtime', from: 'node:22-slim', layers: [30], copyFrom: [{ stage: 'build', mb: 2 }] }], 'build', { 'node:22': 1000, 'node:22-slim': 200 }], expect: 1192 },
      { args: [[{ name: 'base', from: 'alpine', layers: [5] }, { name: 'app', from: 'base', layers: [1, 1] }], 'app', { alpine: 8 }], expect: 15 },
    ],
    starter: S('imageSize(stages, target, baseSizes)'),
    solution: code`
      export function imageSize(stages, target, baseSizes) {
        const stage = stages.find((s) => s.name === target);
        const isStage = stages.some((s) => s.name === stage.from);
        const base = isStage ? imageSize(stages, stage.from, baseSizes) : baseSizes[stage.from];
        const own = stage.layers.reduce((a, b) => a + b, 0);
        const copied = (stage.copyFrom ?? []).reduce((a, c) => a + c.mb, 0);
        return base + own + copied;
      }
    `,
    hints: ['If `from` names another stage, recurse into it.', 'Copies add only the copied MB, not the whole source stage.'],
    explanation: 'A stage built `FROM` another stage inherits all of it, but `COPY --from` brings only the named files. That difference is the whole point of multi-stage builds: 1192 MB to build, 232 MB to ship.',
    skills: ['deployment'],
  }),
  fnEx({
    slug: 'apply-dockerignore',
    title: 'Apply a .dockerignore',
    prompt:
      'Export `applyDockerignore(paths, patterns)` that returns the paths kept in the build context, in their original order. Process patterns in order; for each path the **last** matching pattern decides. Skip blank patterns and `#` comments. Rules:\n\n' +
      '- A pattern starting with `!` re-includes matching paths.\n' +
      '- Strip a trailing `/` from the pattern.\n' +
      '- `*` matches any run of characters except `/`.\n' +
      '- A pattern **without** `/` matches when it matches any single segment of the path (`node_modules` excludes `node_modules/x/y.js` and `pkg/node_modules/z.js`; `*.log` excludes `logs/app.log`).\n' +
      '- A pattern **with** `/` matches from the root: the whole path or any leading run of segments (`src/tmp` excludes `src/tmp/a.js`).',
    fn: 'applyDockerignore',
    cases: [
      { args: [['server.js', 'node_modules/express/index.js', '.git/HEAD', 'logs/app.log', 'package.json', '.env', 'src/tmp/cache.bin', 'src/app.js'], ['node_modules/', '.git', '# local files', '*.log', '.env', '', 'src/tmp']],
        expect: ['server.js', 'package.json', 'src/app.js'] },
      { args: [['README.md', 'docs/guide.md', 'CHANGELOG.md'], ['*.md', '!README.md']], expect: ['README.md'] },
      { args: [['pkg/node_modules/a.js', 'test/fixtures/big.json', 'test/unit.test.js'], ['node_modules', 'test/fixtures']], expect: ['test/unit.test.js'] },
      { args: [['a.js', 'b.js'], []], expect: ['a.js', 'b.js'] },
    ],
    starter: S('applyDockerignore(paths, patterns)'),
    solution: code`
      function glob(p, s) {
        if (p === '') return s === '';
        if (p[0] === '*') {
          for (let i = 0; i <= s.length; i++) {
            if (i > 0 && s[i - 1] === '/') break;
            if (glob(p.slice(1), s.slice(i))) return true;
          }
          return false;
        }
        return s !== '' && p[0] === s[0] && glob(p.slice(1), s.slice(1));
      }

      function matches(pattern, path) {
        const segs = path.split('/');
        if (!pattern.includes('/')) return segs.some((seg) => glob(pattern, seg));
        for (let n = 1; n <= segs.length; n++) if (glob(pattern, segs.slice(0, n).join('/'))) return true;
        return false;
      }

      export function applyDockerignore(paths, patterns) {
        const rules = patterns
          .map((p) => p.trim())
          .filter((p) => p !== '' && !p.startsWith('#'))
          .map((p) => {
            const negate = p.startsWith('!');
            return { negate, pattern: (negate ? p.slice(1) : p).replace(/\\/+$/, '') };
          });
        return paths.filter((path) => {
          let ignored = false;
          for (const r of rules) if (matches(r.pattern, path)) ignored = !r.negate;
          return !ignored;
        });
      }
    `,
    hints: ['Write a tiny recursive glob matcher where `*` cannot cross a `/`.', 'Walk every rule for each path and let the last match set `ignored`.'],
    explanation: 'Everything in the build context is sent to the builder and can be copied into the image, including `.env` files and the whole `.git` history. A good ignore file makes builds faster (less to send and checksum) and safer (no local secrets in layers). These rules are a simplified version of the real `.dockerignore` syntax.',
  }),
  fnEx({
    slug: 'lint-dockerfile',
    title: 'A small Dockerfile linter',
    prompt:
      'Export `lintDockerfile(instructions)` for parsed `[{ op, args, line }]`. Return findings `{ line, rule }` sorted by line, then rule name:\n\n' +
      '- `pin-base-image`: a `FROM` image with no tag or the tag `latest`. Skip `scratch` and names of earlier stages (`FROM node:22 AS build` defines `build`; `AS` is case-insensitive). The tag is after a `:` in the last `/`-segment; an `@sha256:` digest counts as pinned.\n' +
      '- `missing-user`: no `USER` (other than `root` or `0`) after the last `FROM`. Report it on the last `FROM` line.\n' +
      '- `prefer-copy`: an `ADD` whose first source is not an `http(s)://` URL and does not end in `.tar`, `.tar.gz`, or `.tgz`.\n' +
      '- `apt-cache`: a `RUN` containing `apt-get install` without `rm -rf /var/lib/apt/lists`.\n' +
      '- `secret-in-env`: an `ENV` that sets a key containing `PASSWORD`, `SECRET`, or `TOKEN` (case-insensitive). Keys come from `KEY=value` tokens, or from the first word in the `ENV KEY value` form.',
    fn: 'lintDockerfile',
    cases: [
      { args: [[
        { op: 'FROM', args: 'node AS build', line: 1 },
        { op: 'ADD', args: 'src /src', line: 2 },
        { op: 'RUN', args: 'apt-get update && apt-get install -y python3', line: 3 },
        { op: 'FROM', args: 'node:latest', line: 4 },
        { op: 'ENV', args: 'NODE_ENV=production API_TOKEN=abc', line: 5 },
        { op: 'COPY', args: '--from=build /src/dist ./dist', line: 6 },
      ]], expect: [{ line: 1, rule: 'pin-base-image' }, { line: 2, rule: 'prefer-copy' }, { line: 3, rule: 'apt-cache' }, { line: 4, rule: 'missing-user' }, { line: 4, rule: 'pin-base-image' }, { line: 5, rule: 'secret-in-env' }] },
      { args: [[
        { op: 'FROM', args: 'node:22 AS build', line: 1 },
        { op: 'ADD', args: 'https://example.com/tool.tgz /opt/', line: 2 },
        { op: 'RUN', args: 'apt-get install -y curl && rm -rf /var/lib/apt/lists/*', line: 3 },
        { op: 'FROM', args: 'build', line: 4 },
        { op: 'ENV', args: 'DB_password hunter2', line: 5 },
        { op: 'USER', args: 'node', line: 6 },
      ]], expect: [{ line: 5, rule: 'secret-in-env' }] },
      { args: [[{ op: 'FROM', args: 'registry.local:5000/team/app', line: 1 }, { op: 'USER', args: 'root', line: 2 }]], expect: [{ line: 1, rule: 'missing-user' }, { line: 1, rule: 'pin-base-image' }] },
      { args: [[{ op: 'FROM', args: 'node@sha256:abc', line: 1 }, { op: 'ADD', args: 'vendor.tar.gz /v', line: 2 }, { op: 'USER', args: '1000', line: 3 }]], expect: [] },
    ],
    starter: S('lintDockerfile(instructions)'),
    solution: code`
      export function lintDockerfile(instructions) {
        const out = [];
        const stages = new Set();
        let lastFrom = null;
        let hasUser = false;
        for (const { op, args, line } of instructions) {
          if (op === 'FROM') {
            const [image, as, alias] = args.split(/\\s+/);
            const last = image.split('/').pop();
            const pinned = image.includes('@') || (last.includes(':') && last.split(':')[1] !== 'latest');
            if (image !== 'scratch' && !stages.has(image) && !pinned) out.push({ line, rule: 'pin-base-image' });
            if (as && as.toLowerCase() === 'as' && alias) stages.add(alias);
            lastFrom = line;
            hasUser = false;
          } else if (op === 'USER') {
            if (args !== 'root' && args !== '0') hasUser = true;
          } else if (op === 'ADD') {
            const src = args.split(/\\s+/).filter((tok) => !tok.startsWith('--'))[0];
            if (!/^https?:\\/\\//.test(src) && !/\\.(tar|tar\\.gz|tgz)$/.test(src)) out.push({ line, rule: 'prefer-copy' });
          } else if (op === 'RUN') {
            if (args.includes('apt-get install') && !args.includes('rm -rf /var/lib/apt/lists')) out.push({ line, rule: 'apt-cache' });
          } else if (op === 'ENV') {
            const keys = args.includes('=') ? args.split(/\\s+/).map((tok) => tok.split('=')[0]) : [args.split(/\\s+/)[0]];
            if (keys.some((k) => /PASSWORD|SECRET|TOKEN/i.test(k))) out.push({ line, rule: 'secret-in-env' });
          }
        }
        if (lastFrom !== null && !hasUser) out.push({ line: lastFrom, rule: 'missing-user' });
        return out.sort((a, b) => a.line - b.line || (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0));
      }
    `,
    hints: ['Track stage aliases and reset "has a USER" every time a new `FROM` starts a stage.', 'For the tag, look only at the last `/` segment so a registry port is not mistaken for a tag.'],
    explanation: 'Each rule maps to a real production problem: unpinned bases change under you, root containers widen the blast radius of a bug, `ADD` has surprising extraction and URL behavior, apt lists bloat layers, and `ENV` secrets are readable by anyone with the image. Real linters such as hadolint check many more rules in the same style.',
    skills: ['deployment'],
  }),
  fnEx({
    slug: 'effective-env',
    title: 'The environment a container really sees',
    prompt:
      'Export `effectiveEnv(imageEnv, args, hostEnv)`. `imageEnv` holds the `ENV` values baked into the image. `args` is a `docker run`-style argument list. For each `-e` or `--env` flag, read the next argument:\n\n' +
      '- `KEY=VALUE` sets `KEY` (split at the **first** `=`, so values may contain `=`).\n' +
      '- `KEY` alone copies `hostEnv[KEY]` if it is defined; otherwise it is skipped.\n\n' +
      'Later flags override earlier ones, and flags override the image. Ignore every other argument. Return the merged object.',
    fn: 'effectiveEnv',
    cases: [
      { args: [{ NODE_ENV: 'production', PORT: '3000' }, ['--rm', '-e', 'PORT=8080', '-e', 'DATABASE_URL', '-p', '8080:8080'], { DATABASE_URL: 'pg://db/app', HOME: '/root' }],
        expect: { NODE_ENV: 'production', PORT: '8080', DATABASE_URL: 'pg://db/app' } },
      { args: [{}, ['--env', 'QUERY=a=1&b=2', '-e', 'MISSING', '-e', 'X=1', '-e', 'X=2'], {}], expect: { QUERY: 'a=1&b=2', X: '2' } },
      { args: [{ A: '1' }, ['-d', 'image:tag'], { A: 'host' }], expect: { A: '1' } },
    ],
    starter: S('effectiveEnv(imageEnv, args, hostEnv)'),
    solution: code`
      export function effectiveEnv(imageEnv, args, hostEnv) {
        const out = { ...imageEnv };
        for (let i = 0; i < args.length; i++) {
          if (args[i] !== '-e' && args[i] !== '--env') continue;
          const spec = args[++i] ?? '';
          const eq = spec.indexOf('=');
          if (eq >= 0) out[spec.slice(0, eq)] = spec.slice(eq + 1);
          else if (hostEnv[spec] !== undefined) out[spec] = hostEnv[spec];
        }
        return out;
      }
    `,
    hints: ['Advance the index past the flag\'s value with `++i`.', '`indexOf("=")` finds the first equals sign.'],
    explanation: 'Images carry defaults, and the runtime injects per-environment config. That is the twelve-factor split applied to containers. The pass-through form (`-e DATABASE_URL`) keeps secret values out of command lines and shell history.',
  }),
  parsonsEx({
    slug: 'parsons-graceful-shutdown',
    title: 'A graceful shutdown handler',
    prompt: 'Arrange the lines into `shutdown(server, db, log)`, run on SIGTERM: stop taking new requests, wait for in-flight requests, release the database, and return exit code 0.',
    lines: [
      'async function shutdown(server, db, log) {',
      "  log('SIGTERM received');",
      '  server.stopAccepting();',
      '  await server.drain();',
      '  await db.close();',
      "  log('shutdown complete');",
      '  return 0;',
      '}',
    ],
    distractors: ['  server.killConnections();'],
    hints: ['In-flight requests still need the database.', 'What must happen before you wait for requests to finish?'],
    explanation: 'Stopping new work first means the drain can actually finish. Draining before closing the pool lets the last requests complete their queries. Killing connections (the distractor) is what SIGKILL does for you if you run out of time; doing it yourself throws away the grace period.',
    skills: ['reliability', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-close-db-first',
    title: 'Errors during every deploy',
    prompt: 'During each deploy, a handful of requests on the old container fail with `Error: pool is closed` in the second before it exits. Requests that start after SIGTERM are correctly rejected. Click the line that causes the failures.',
    code: code`
      function onSigterm(server, db, log) {
        server.ready = false;
        db.close();
        server.close(() => {
          log('all requests drained');
        });
      }`,
    bugLines: [3],
    hints: ['Which requests are still running when line 3 executes?'],
    explanation: 'The pool closes immediately, while `server.close` is still waiting for in-flight requests, and those requests then fail their queries. Move `db.close()` into the `server.close` callback so it runs only after the drain.',
    skills: ['debugging', 'reliability'],
  }),
  fnEx({
    slug: 'shutdown-timeline',
    title: 'Predict a shutdown',
    prompt:
      'Export `shutdownTimeline({ termAt, graceMs, inflight })` where `inflight` is `[{ id, doneAt }]`. Requests with `doneAt <= termAt` already finished; ignore them. Return `{ finished, killed, exitAt, exitCode }`:\n\n' +
      '- `finished`: ids that complete by `termAt + graceMs`, in input order.\n' +
      '- `killed`: the rest, in input order.\n' +
      '- If anything is killed, `exitAt` is `termAt + graceMs` and `exitCode` is `137`. Otherwise `exitAt` is the latest `doneAt` among finished requests (or `termAt` if there are none) and `exitCode` is `0`.',
    fn: 'shutdownTimeline',
    cases: [
      { args: [{ termAt: 1000, graceMs: 5000, inflight: [{ id: 'r1', doneAt: 400 }, { id: 'r2', doneAt: 1200 }, { id: 'r3', doneAt: 9000 }] }], expect: { finished: ['r2'], killed: ['r3'], exitAt: 6000, exitCode: 137 } },
      { args: [{ termAt: 0, graceMs: 30000, inflight: [{ id: 'a', doneAt: 2500 }, { id: 'b', doneAt: 800 }] }], expect: { finished: ['a', 'b'], killed: [], exitAt: 2500, exitCode: 0 } },
      { args: [{ termAt: 500, graceMs: 10000, inflight: [] }], expect: { finished: [], killed: [], exitAt: 500, exitCode: 0 } },
      { args: [{ termAt: 100, graceMs: 100, inflight: [{ id: 'edge', doneAt: 200 }] }], expect: { finished: ['edge'], killed: [], exitAt: 200, exitCode: 0 } },
    ],
    starter: S('shutdownTimeline({ termAt, graceMs, inflight })'),
    solution: code`
      export function shutdownTimeline({ termAt, graceMs, inflight }) {
        const deadline = termAt + graceMs;
        const live = inflight.filter((r) => r.doneAt > termAt);
        const finished = live.filter((r) => r.doneAt <= deadline);
        const killed = live.filter((r) => r.doneAt > deadline);
        if (killed.length) return { finished: finished.map((r) => r.id), killed: killed.map((r) => r.id), exitAt: deadline, exitCode: 137 };
        const exitAt = Math.max(termAt, ...finished.map((r) => r.doneAt));
        return { finished: finished.map((r) => r.id), killed: [], exitAt, exitCode: 0 };
      }
    `,
    hints: ['The deadline is `termAt + graceMs`; a request finishing exactly then still counts.', '`Math.max(termAt, ...values)` handles the empty case.'],
    explanation: 'A clean shutdown exits as soon as the last request finishes, not at the deadline, so deploys stay fast. Exit code 137 in your platform\'s logs is the signature of requests being cut off: either the grace period is too short or something never finishes.',
    skills: ['reliability'],
  }),
  matchEx({
    slug: 'match-dockerfile-instructions',
    prompt: 'Match each Dockerfile instruction with what it does.',
    pairs: [
      ['`FROM`', 'Chooses the base image a stage starts from'],
      ['`RUN`', 'Executes a command at build time and saves the result as a layer'],
      ['`COPY`', 'Adds files from the build context or another stage'],
      ['`CMD`', 'Sets the default command the container starts with'],
      ['`USER`', 'Sets which account later steps and the process run as'],
      ['`ENV`', 'Bakes an environment variable into the image'],
    ],
    hints: ['Separate what happens at build time from what happens when the container starts.'],
    explanation: '`RUN` happens during the build; `CMD` describes what happens at container start. `ENV` values are stored in the image, which is why secrets do not belong there.',
  }),
  codeEx({
    slug: 'graceful-server',
    title: 'A draining server on a fake clock',
    prompt:
      'Export `createGracefulServer({ clock, graceMs })`, where `clock.now()` returns milliseconds. Return an object with:\n\n' +
      '- `handle(id, durationMs)`: when running, record a request that finishes at `now + durationMs` and return `"accepted"`. Otherwise return `"rejected"` and record the result.\n' +
      '- `sigterm()`: start draining (only the first call counts; remember the time), then run `tick()`.\n' +
      '- `tick()`: complete every request whose finish time is `<= now` (result `"done"`). While draining: if nothing is in flight, exit with code `0`; else if `now >= termAt + graceMs`, mark every remaining request `"killed"` and exit with code `137`.\n' +
      '- `status()`: `{ state, ready, inflight, exitCode }` where `state` is `"running"`, `"draining"`, or `"exited"`, `ready` is true only while running, and `exitCode` is `null` until exit.\n' +
      '- `results()`: a copy of `{ [id]: "done" | "killed" | "rejected" }`.',
    starter: S('createGracefulServer({ clock, graceMs })'),
    solution: code`
      export function createGracefulServer({ clock, graceMs }) {
        let state = 'running';
        let termAt = null;
        let exitCode = null;
        const inflight = new Map();
        const results = {};
        function tick() {
          const now = clock.now();
          for (const [id, doneAt] of inflight) {
            if (doneAt <= now) {
              results[id] = 'done';
              inflight.delete(id);
            }
          }
          if (state !== 'draining') return;
          if (inflight.size === 0) {
            state = 'exited';
            exitCode = 0;
          } else if (now >= termAt + graceMs) {
            for (const id of inflight.keys()) results[id] = 'killed';
            inflight.clear();
            state = 'exited';
            exitCode = 137;
          }
        }
        return {
          handle(id, durationMs) {
            if (state !== 'running') {
              results[id] = 'rejected';
              return 'rejected';
            }
            inflight.set(id, clock.now() + durationMs);
            return 'accepted';
          },
          sigterm() {
            if (state === 'running') {
              state = 'draining';
              termAt = clock.now();
            }
            tick();
          },
          tick,
          status() {
            return { state, ready: state === 'running', inflight: inflight.size, exitCode };
          },
          results() {
            return { ...results };
          },
        };
      }
    `,
    tests: [
      t('drains and exits cleanly', `${has('createGracefulServer')}
        ${CLOCK}
        const clock = makeClock(0);
        const s = mod.createGracefulServer({ clock, graceMs: 5000 });
        assert.equal(s.handle('a', 300), 'accepted');
        assert.equal(s.handle('b', 2000), 'accepted');
        clock.advance(500); s.tick();
        assert.deepStrictEqual(s.status(), { state: 'running', ready: true, inflight: 1, exitCode: null });
        s.sigterm();
        assert.deepStrictEqual(s.status(), { state: 'draining', ready: false, inflight: 1, exitCode: null });
        assert.equal(s.handle('c', 10), 'rejected');
        clock.advance(1500); s.tick();
        assert.deepStrictEqual(s.status(), { state: 'exited', ready: false, inflight: 0, exitCode: 0 });
        assert.deepStrictEqual(s.results(), { a: 'done', b: 'done', c: 'rejected' });`),
      t('kills what is left at the deadline', `${has('createGracefulServer')}
        ${CLOCK}
        const clock = makeClock(1000);
        const s = mod.createGracefulServer({ clock, graceMs: 3000 });
        s.handle('slow', 60000); s.handle('quick', 100);
        s.sigterm();
        clock.advance(2999); s.tick();
        assert.equal(s.status().state, 'draining');
        s.sigterm();
        clock.advance(1); s.tick();
        assert.deepStrictEqual(s.status(), { state: 'exited', ready: false, inflight: 0, exitCode: 137 });
        assert.deepStrictEqual(s.results(), { quick: 'done', slow: 'killed' }, 'a second SIGTERM must not restart the grace period');`),
      t('SIGTERM with nothing in flight exits at once', `${has('createGracefulServer')}
        ${CLOCK}
        const s = mod.createGracefulServer({ clock: makeClock(0), graceMs: 1000 });
        s.sigterm();
        assert.equal(s.status().exitCode, 0);
        const r = s.results(); r.x = 'done';
        assert.deepStrictEqual(s.results(), {}, 'results returns a copy');`),
    ],
    hints: ['Store in-flight requests in a `Map` from id to finish time.', 'Put all the time-based logic in `tick()` and have `sigterm()` call it.', 'Only set `termAt` on the first SIGTERM.'],
    explanation: 'Modeling shutdown on a fake clock lets you test the edge cases that are painful in real life: a request that outlives the grace period, a repeated signal, and an idle server that should exit immediately. Real servers follow the same state machine: running, draining, exited.',
    skills: ['reliability'],
  }),
  codeEx({
    slug: 'final-image-files',
    title: 'Challenge: what ends up in the final image?',
    difficulty: 3,
    prompt:
      'Export `finalImageFiles(text, { context, images, runs })` that simulates a multi-stage Dockerfile and returns the final stage\'s file system as an object with **sorted** keys (absolute paths to contents). Parse with the earlier rules, then:\n\n' +
      '- `FROM ref [AS name]` starts a stage with working directory `/`. Its files are a copy of an earlier stage named `ref`, else a copy of `images[ref]` (absolute paths), else empty.\n' +
      '- `WORKDIR p` sets the working directory (resolved against the current one).\n' +
      '- `RUN cmd`: if `runs[cmd]` exists, write each of its relative paths (resolved against the working directory).\n' +
      '- `COPY [--from=stage] src... dest`: sources come from `context` (relative paths) or, with `--from`, from that stage\'s files (absolute `src`). `dest` resolves against the working directory. It is a **directory** if it ends with `/`, is `.`, or there are several sources. A source of `.` (or `/` with `--from`) copies everything, keeping relative paths. A source naming a file copies it into a directory dest by basename, or to `dest` exactly otherwise. A source naming a directory copies its contents into `dest`, keeping paths relative to that directory. A source matching nothing throws an error that includes the source.\n' +
      '- Ignore other instructions.',
    starter: S('finalImageFiles(text, { context, images, runs })'),
    solution: PARSE + '\n\n' + code`
      function resolve(cwd, p) {
        const segs = [];
        for (const s of ((p.startsWith('/') ? '' : cwd) + '/' + p).split('/')) {
          if (s === '' || s === '.') continue;
          if (s === '..') segs.pop();
          else segs.push(s);
        }
        return '/' + segs.join('/');
      }

      function join(dir, rel) {
        return dir === '/' ? '/' + rel : dir + '/' + rel;
      }

      export function finalImageFiles(text, { context, images, runs }) {
        const stages = {};
        let fs = {};
        let cwd = '/';
        for (const { op, args } of parseDockerfile(text)) {
          const tokens = args.split(/\\s+/);
          if (op === 'FROM') {
            const ref = tokens[0];
            fs = { ...(stages[ref] ?? images[ref] ?? {}) };
            cwd = '/';
            if (tokens[1] && tokens[1].toLowerCase() === 'as' && tokens[2]) stages[tokens[2]] = fs;
          } else if (op === 'WORKDIR') {
            cwd = resolve(cwd, args);
          } else if (op === 'RUN') {
            for (const [rel, content] of Object.entries(runs[args] ?? {})) fs[resolve(cwd, rel)] = content;
          } else if (op === 'COPY') {
            const fromFlag = tokens.find((tok) => tok.startsWith('--from='));
            const rest = tokens.filter((tok) => !tok.startsWith('--'));
            const destRaw = rest[rest.length - 1];
            const sources = rest.slice(0, -1);
            const dest = resolve(cwd, destRaw);
            const isDir = destRaw.endsWith('/') || destRaw === '.' || sources.length > 1;
            const fromFs = fromFlag ? stages[fromFlag.slice(7)] ?? {} : context;
            for (const raw of sources) {
              const src = fromFlag ? resolve('/', raw) : raw.replace(/^\\.\\//, '').replace(/\\/+$/, '');
              const all = fromFlag ? src === '/' : src === '.' || src === '';
              const keys = Object.keys(fromFs);
              const picked = [];
              for (const k of keys) {
                if (all) picked.push([k, fromFlag ? k.slice(1) : k]);
                else if (k === src) picked.push([k, null]);
                else if (k.startsWith(src + '/')) picked.push([k, k.slice(src.length + 1)]);
              }
              if (!picked.length) throw new Error('COPY failed: ' + raw + ' not found');
              for (const [k, rel] of picked) {
                const target = rel !== null ? join(dest, rel) : isDir ? join(dest, k.split('/').pop()) : dest;
                fs[target] = fromFs[k];
              }
            }
          }
        }
        return Object.fromEntries(Object.keys(fs).sort().map((k) => [k, fs[k]]));
      }
    `,
    tests: [
      t('a build stage does not leak into the runtime image', `${has('finalImageFiles')}
        const text = [
          'FROM node:22 AS build', 'WORKDIR /src', 'COPY package.json package-lock.json ./', 'RUN npm ci', 'COPY . .', 'RUN npm run build', '',
          'FROM node:22-slim', 'WORKDIR /app', 'COPY --from=build /src/dist ./dist', 'COPY --from=build /src/package.json .', 'RUN npm ci --omit=dev', 'USER node', 'CMD ["node", "dist/server.js"]',
        ].join('\\n');
        const out = mod.finalImageFiles(text, {
          context: { 'package.json': '{}', 'package-lock.json': 'lock', 'src/server.ts': 'ts', 'README.md': 'docs' },
          images: { 'node:22': { '/usr/bin/node': 'bin', '/usr/bin/gcc': 'compiler' }, 'node:22-slim': { '/usr/bin/node': 'bin' } },
          runs: { 'npm ci': { 'node_modules/typescript/index.js': 'tsc' }, 'npm run build': { 'dist/server.js': 'js' }, 'npm ci --omit=dev': { 'node_modules/express/index.js': 'express' } },
        });
        assert.deepStrictEqual(out, { '/app/dist/server.js': 'js', '/app/node_modules/express/index.js': 'express', '/app/package.json': '{}', '/usr/bin/node': 'bin' });
        assert.deepStrictEqual(Object.keys(out), Object.keys(out).slice().sort(), 'keys are sorted');`),
      t('stages can build on stages; file copies into directories', `${has('finalImageFiles')}
        const text = 'FROM alpine:3.20 AS base\\nRUN make-config\\nFROM base\\nCOPY config.yml /etc/app/\\nWORKDIR /srv\\nCOPY a.txt b.txt conf/\\nCOPY a.txt renamed.txt';
        const out = mod.finalImageFiles(text, { context: { 'config.yml': 'c', 'a.txt': 'A', 'b.txt': 'B' }, images: { 'alpine:3.20': { '/bin/sh': 'sh' } }, runs: { 'make-config': { 'etc/app/defaults.yml': 'd' } } });
        assert.deepStrictEqual(out, { '/bin/sh': 'sh', '/etc/app/config.yml': 'c', '/etc/app/defaults.yml': 'd', '/srv/conf/a.txt': 'A', '/srv/conf/b.txt': 'B', '/srv/renamed.txt': 'A' });`),
      t('missing sources fail the build', `${has('finalImageFiles')}
        assert.throws(() => mod.finalImageFiles('FROM scratch\\nCOPY nothing.txt /', { context: {}, images: {}, runs: {} }), /nothing\\.txt/);
        const out = mod.finalImageFiles('FROM scratch\\nCOPY . /app/', { context: { 'x/y.js': '1' }, images: {}, runs: {} });
        assert.deepStrictEqual(out, { '/app/x/y.js': '1' });`),
    ],
    hints: ['Keep each named stage\'s file map so `--from` and `FROM <stage>` can find it.', 'Write `resolve(cwd, path)` once and use it for WORKDIR, RUN outputs, and COPY destinations.', 'Decide "is dest a directory?" before copying, from the raw destination text and the number of sources.'],
    explanation: 'Simulating the file system makes the multi-stage promise concrete: the compiler in `node:22` and the TypeScript sources never reach the runtime stage, because only `COPY --from` moves files across. The same model explains the most common mistake, a `COPY` into a path you meant as a directory but wrote without a trailing slash.',
    skills: ['deployment'],
  }),
]);

export default module_(M, 'Containers & Images', [layers, runtime]);
