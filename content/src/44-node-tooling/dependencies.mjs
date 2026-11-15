import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested } from './_kit.mjs';

const C = 'node-tooling/dependencies';

// Test-side fixtures: an in-memory registry (name -> version -> dependency ranges), a reference
// range check, and pick(name, range) returning the newest matching version.
const REG_PRE = `
const nums = (v) => v.split('.').map(Number);
const cmpV = (a, b) => { const x = nums(a), y = nums(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; };
const satisfies = (version, range) => range.trim().split(/\\s+/).flatMap((part) => {
  if (part[0] === '^' || part[0] === '~') {
    const v = part.slice(1); const [M, m, p] = nums(v);
    const upper = part[0] === '~' ? M + '.' + (m + 1) + '.0' : M > 0 ? (M + 1) + '.0.0' : m > 0 ? '0.' + (m + 1) + '.0' : '0.0.' + (p + 1);
    return [['>=', v], ['<', upper]];
  }
  const mm = /^(>=|<=|>|<|=)?(.+)$/.exec(part); return [[mm[1] || '=', mm[2]]];
}).every(([op, v]) => { const c = cmpV(version, v); return op === '>=' ? c >= 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : op === '<' ? c < 0 : c === 0; });
const registry = {
  express: { '4.18.0': { body: '^1.0.0', debug: '^2.0.0' }, '4.19.2': { body: '^1.2.0', debug: '^2.6.0' } },
  body: { '1.0.0': {}, '1.2.0': { debug: '^2.0.0' }, '1.3.1': { debug: '^2.0.0' } },
  debug: { '2.0.0': { ms: '2.0.0' }, '2.6.9': { ms: '2.0.0' }, '3.2.7': { ms: '^2.1.1' } },
  ms: { '2.0.0': {}, '2.1.1': {}, '2.1.3': {} },
  a: { '1.0.0': { c: '^1.0.0' } }, b: { '1.0.0': { c: '^1.0.0' } }, c: { '1.0.0': {}, '1.4.0': {} },
};
const pick = (name, range) => {
  const ok = Object.keys(registry[name] ?? {}).filter((v) => satisfies(v, range)).sort(cmpV);
  return ok.length ? ok[ok.length - 1] : null;
};
`;

// A resolved tree for drills: { name: { version, dependencies: {...} } }
const TREE = {
  express: { version: '4.19.2', dependencies: {
    body: { version: '1.3.1', dependencies: { debug: { version: '2.6.9', dependencies: { ms: { version: '2.0.0', dependencies: {} } } } } },
    debug: { version: '2.6.9', dependencies: { ms: { version: '2.0.0', dependencies: {} } } },
  } },
  debug: { version: '3.2.7', dependencies: { ms: { version: '2.1.3', dependencies: {} } } },
};
const SMALL_TREE = {
  a: { version: '1.0.0', dependencies: { c: { version: '1.4.0', dependencies: {} } } },
  b: { version: '1.0.0', dependencies: { c: { version: '1.4.0', dependencies: {} } } },
};

// ---------------------------------------------------------------- Lesson 1

const depTrees = lesson('dep-trees', 'Dependency Trees and node_modules', `
## From a few ranges to hundreds of folders

Your \`package.json\` lists a handful of **direct** dependencies. Each of them has its own dependencies, and so on. Those are **transitive** dependencies, and together they form a tree. Installing means two jobs:

1. **Resolve**: for every \`name@range\`, choose a concrete version (the newest one the range allows) and repeat for its dependencies.
2. **Lay out**: decide where each package goes inside \`node_modules\` so Node's lookup finds the right version.

### Worked example

Registry (simplified):

\`\`\`text
express 4.19.2  needs  body ^1.2.0, debug ^2.6.0
body    1.3.1   needs  debug ^2.0.0
debug   2.6.9 / 3.2.7
\`\`\`

Your app needs \`express ^4.0.0\` and \`debug ^3.0.0\`.

1. \`express ^4.0.0\` resolves to \`4.19.2\`. \`debug ^3.0.0\` resolves to \`3.2.7\`.
2. Express needs \`debug ^2.6.0\`, which resolves to \`2.6.9\`. Two versions of \`debug\` are now required.
3. Node finds a package by walking **up** from the importing file: \`./node_modules/debug\`, then \`../node_modules/debug\`, and so on. So npm puts \`debug@3.2.7\` at the top (\`node_modules/debug\`) for your app, and nests \`debug@2.6.9\` inside express: \`node_modules/express/node_modules/debug\`.
4. Everything without a conflict is **hoisted** to the top level and shared, which is called deduplication.

\`\`\`text
node_modules/
  express/                 4.19.2
    node_modules/debug/    2.6.9   (only express sees this one)
  body/                    1.3.1
  debug/                   3.2.7   (your app sees this one)
\`\`\`

### Common mistakes

- Importing a transitive dependency you never declared. It works only because it happened to be hoisted, and breaks when the tree changes. Declare everything you import.
- Assuming one version per package. Multiple versions are normal; \`npm ls <name>\` shows them all.
- Treating a conflict as an error. npm resolves it by nesting; only peer dependencies cannot be nested.
`, [
  quiz({
    slug: 'quiz-why-nested',
    prompt: 'Why does npm sometimes create `node_modules/express/node_modules/debug` instead of using `node_modules/debug`?',
    options: ['Express needs a different `debug` version than the one at the top level', 'Express is a scoped package', 'The top-level copy failed its integrity check', 'Nested folders install faster'],
    answer: 0,
    hints: ['Only one folder can be called `node_modules/debug`.'],
    explanation: 'The top-level slot holds one version. When a package needs a version that conflicts with it, npm nests a private copy under that package. Node\'s upward lookup finds the nested copy first from inside express.',
  }),
  flashcard({
    slug: 'card-transitive',
    front: 'What is a transitive dependency?',
    back: 'A package you did not list yourself but get because one of your dependencies (or their dependencies) needs it.',
    explanation: 'Most of `node_modules` is transitive. They still run in your app, which is why lockfiles and audits cover the whole tree.',
  }),
  stepsEx({
    slug: 'worked-resolve-by-hand',
    title: 'Resolving a tree by hand',
    prompt: 'Registry: `a@1.0.0` needs `c ^1.0.0`; `b@1.0.0` needs `c ^1.0.0`; `c` has versions `1.0.0` and `1.4.0`. The app needs `a ^1.0.0` and `b ^1.0.0`.',
    steps: [
      { text: 'Resolve the direct dependencies first: `a ^1.0.0` → `1.0.0`, `b ^1.0.0` → `1.0.0`.',
        question: 'Which version of `c` does `a` get?', options: ['`1.0.0`, the lowest match', '`1.4.0`, the newest match', 'Both'], answer: 1 },
      { text: 'Resolution picks the **newest** version that satisfies the range, so `c ^1.0.0` → `1.4.0`.',
        question: '`b` also asks for `c ^1.0.0`. How many copies of `c` end up in `node_modules`?', options: ['One, shared at the top level', 'Two, one under each parent', 'Zero, `c` is a transitive dependency'], answer: 0 },
      { text: 'Both resolve to `c@1.4.0`, so a single copy at `node_modules/c` serves both. That is deduplication.',
        question: 'Tomorrow `c@1.5.0` is published. What does a fresh install (no lockfile) pick?', options: ['`1.4.0`, because it was picked before', '`1.5.0`', 'It fails'], answer: 1 },
      { text: 'Without a lockfile, every install re-resolves ranges, and `1.5.0` is the newest match. That drift is exactly what the lockfile lesson fixes.' },
    ],
    hints: ['A range picks the newest version it allows.'],
    explanation: 'Resolution is a recursive "newest matching version" search, and layout shares any package whose version agrees. Seeing the tree by hand makes it clear why a new publish can change your install even though your `package.json` did not change.',
  }),
  drill({
    slug: 'latest-version', title: 'Latest version in the registry', difficulty: 1,
    prompt: 'Export `latestVersion(registry, name)`. `registry` maps package names to objects keyed by version. Return the highest release version (ignore versions containing `-`), comparing numerically, or `null` if the package or a release is missing.',
    fn: 'latestVersion', params: 'registry, name',
    sol: code`
      export function latestVersion(registry, name) {
        const nums = (v) => v.split('.').map(Number);
        let best = null;
        for (const v of Object.keys(registry[name] ?? {})) {
          if (v.includes('-')) continue;
          if (best === null) { best = v; continue; }
          const [a, b] = [nums(v), nums(best)];
          if ((a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) > 0) best = v;
        }
        return best;
      }`,
    cases: [
      [[{ ms: { '2.0.0': {}, '2.1.3': {}, '2.1.10': {} } }, 'ms'], '2.1.10'],
      [[{ x: { '1.0.0': {}, '2.0.0-beta.1': {} } }, 'x'], '1.0.0'],
      [[{ x: { '1.0.0': {} } }, 'missing'], null],
      [[{ x: { '3.0.0-rc.1': {} } }, 'x'], null],
    ],
    hints: ['Object keys give you the versions.', 'Compare major, then minor, then patch as numbers.'],
    why: '"Latest" is the highest stable release, not the last key and not the alphabetically largest. `2.1.10` beats `2.1.3` numerically, and prereleases are skipped because they are opt-in.',
    skills: ['semver'],
  }),
  tested({
    slug: 'resolve-tree', title: 'Resolve a dependency tree',
    prompt: [
      'Export `resolveTree(deps, registry, pick)`. `deps` maps names to ranges. `registry[name][version]` is that version\'s own dependency map. `pick(name, range)` returns the version to use, or `null`.',
      'Return a nested tree: for each name in `deps`, `{ version, dependencies }` where `dependencies` is the resolved tree of that version\'s dependencies (`{}` if none).',
      'If `pick` returns `null`, throw an `Error` with the message `"No version of NAME matches RANGE"`. The registry has no cycles.',
    ].join('\n'),
    fn: 'resolveTree', params: 'deps, registry, pick',
    pre: REG_PRE,
    sol: code`
      export function resolveTree(deps, registry, pick) {
        const tree = {};
        for (const [name, range] of Object.entries(deps)) {
          const version = pick(name, range);
          if (version === null) throw new Error('No version of ' + name + ' matches ' + range);
          tree[name] = { version, dependencies: resolveTree(registry[name][version], registry, pick) };
        }
        return tree;
      }`,
    tests: [
      ['resolves the whole tree', `assert.deepStrictEqual(mod.resolveTree({ express: '^4.0.0', debug: '^3.0.0' }, registry, pick), ${JSON.stringify(TREE)});`],
      ['shared dependencies resolve under each parent', `assert.deepStrictEqual(mod.resolveTree({ a: '^1.0.0', b: '^1.0.0' }, registry, pick), ${JSON.stringify(SMALL_TREE)});`],
      ['older ranges pick older versions', `const t = mod.resolveTree({ express: '~4.18.0' }, registry, pick); assert.equal(t.express.version, '4.18.0'); assert.equal(t.express.dependencies.body.version, '1.3.1');`],
      ['unsatisfiable range throws', `assert.throws(() => mod.resolveTree({ express: '^5.0.0' }, registry, pick), /No version of express matches \\^5\\.0\\.0/); assert.throws(() => mod.resolveTree({ a: '1.0.0', ms: '^9.0.0' }, registry, pick), /No version of ms matches/);`],
      ['no dependencies gives an empty tree', `assert.deepStrictEqual(mod.resolveTree({}, registry, pick), {});`],
    ],
    hints: ['Resolving a dependency map is the same job at every level, so recurse.', 'The recursive call takes `registry[name][version]` as its `deps`.'],
    why: 'Resolution is naturally recursive: resolving a package means resolving its dependency map, which has the same shape as yours. Throwing a clear error for an unsatisfiable range mirrors npm\'s `ETARGET` error, which names the package and range that failed.',
    skills: ['dependency-management', 'recursion'],
  }),
  tested({
    slug: 'flat-install', title: 'A flat install and its conflicts',
    prompt: [
      'Some installers try a completely flat layout: one version per name. Export `flatInstall(deps, registry, pick)` returning `{ installed, conflicts }`.',
      '- Process requirements breadth-first: start with `deps` in key order; when a package is installed for the first time, queue its own dependencies (in key order).',
      '- `installed` maps each name to the first version chosen for it.',
      '- If a later requirement picks a different version, do not change `installed`; add `"NAME@NEW conflicts with NAME@INSTALLED"` to `conflicts` (no duplicate messages).',
    ].join('\n'),
    fn: 'flatInstall', params: 'deps, registry, pick',
    pre: REG_PRE,
    sol: code`
      export function flatInstall(deps, registry, pick) {
        const installed = {};
        const conflicts = [];
        const queue = Object.entries(deps);
        while (queue.length) {
          const [name, range] = queue.shift();
          const version = pick(name, range);
          if (!(name in installed)) {
            installed[name] = version;
            queue.push(...Object.entries(registry[name][version]));
          } else if (installed[name] !== version) {
            const msg = name + '@' + version + ' conflicts with ' + name + '@' + installed[name];
            if (!conflicts.includes(msg)) conflicts.push(msg);
          }
        }
        return { installed, conflicts };
      }`,
    tests: [
      ['records a conflict', `assert.deepStrictEqual(mod.flatInstall({ express: '^4.0.0', debug: '^3.0.0' }, registry, pick), { installed: { express: '4.19.2', debug: '3.2.7', body: '1.3.1', ms: '2.1.3' }, conflicts: ['debug@2.6.9 conflicts with debug@3.2.7'] });`],
      ['agreeing versions are shared', `assert.deepStrictEqual(mod.flatInstall({ a: '^1.0.0', b: '^1.0.0' }, registry, pick), { installed: { a: '1.0.0', b: '1.0.0', c: '1.4.0' }, conflicts: [] });`],
      ['breadth-first order decides the winner', `const r = mod.flatInstall({ express: '^4.0.0', ms: '2.1.1' }, registry, pick); assert.equal(r.installed.ms, '2.1.1'); assert.equal(r.installed.debug, '2.6.9'); assert.deepStrictEqual(r.conflicts, ['ms@2.0.0 conflicts with ms@2.1.1']);`],
    ],
    hints: ['Use an array as a queue: `push` to the back, `shift` from the front.', 'Only queue a package\'s dependencies the first time it is installed.'],
    why: 'A flat layout can only hold one version per name, so the first resolution wins and everything else is a conflict. That is the problem npm solves by nesting, and the one pnpm and Yarn Plug\'n\'Play solve with different layouts. Breadth-first order matters: your direct dependencies are processed first, so they get the top-level slot.',
    skills: ['dependency-management'],
  }),
  drill({
    slug: 'unique-packages', title: 'Count the installed packages',
    prompt: 'Export `uniquePackages(tree)` returning how many distinct `name@version` pairs appear anywhere in a resolved tree (shape `{ name: { version, dependencies } }`).',
    fn: 'uniquePackages', params: 'tree',
    sol: code`
      export function uniquePackages(tree) {
        const seen = new Set();
        const walk = (t) => {
          for (const [name, node] of Object.entries(t)) {
            seen.add(name + '@' + node.version);
            walk(node.dependencies);
          }
        };
        walk(tree);
        return seen.size;
      }`,
    cases: [
      [[TREE], 6],
      [[SMALL_TREE], 3],
      [[{}], 0],
    ],
    hints: ['Walk the tree recursively and add `name@version` strings to a `Set`.', "For each `[name, node]` in `Object.entries(tree)`, add `name + '@' + node.version`, then recurse into `node.dependencies ?? {}`. The answer is the Set's `size`, so a package repeated at several depths counts once."],
    why: 'The tree above mentions `debug@2.6.9` and `ms@2.0.0` twice, but each is one package, so the count is 6: express, body, debug 2.6.9, debug 3.2.7, ms 2.0.0, ms 2.1.3. Counting distinct pairs is how you measure the real size of your dependency footprint.',
    skills: ['recursion', 'dependency-management'],
  }),
  drill({
    slug: 'why-paths', title: 'Why is this package installed?',
    prompt: 'Like `npm explain`, export `whyPaths(tree, target)` returning every path from the root to a package named `target`, formatted as `"name@version > name@version > ..."`, sorted alphabetically.',
    fn: 'whyPaths', params: 'tree, target',
    sol: code`
      export function whyPaths(tree, target) {
        const out = [];
        const walk = (t, path) => {
          for (const [name, node] of Object.entries(t)) {
            const here = [...path, name + '@' + node.version];
            if (name === target) out.push(here.join(' > '));
            walk(node.dependencies, here);
          }
        };
        walk(tree, []);
        return out.sort();
      }`,
    cases: [
      [[TREE, 'ms'], ['debug@3.2.7 > ms@2.1.3', 'express@4.19.2 > body@1.3.1 > debug@2.6.9 > ms@2.0.0', 'express@4.19.2 > debug@2.6.9 > ms@2.0.0']],
      [[TREE, 'debug'], ['debug@3.2.7', 'express@4.19.2 > body@1.3.1 > debug@2.6.9', 'express@4.19.2 > debug@2.6.9']],
      [[TREE, 'react'], []],
    ],
    hints: ['Carry the path so far down the recursion.', 'Keep walking below a match; the target could appear deeper too.'],
    why: 'When an audit flags a vulnerable transitive package, the first question is "who pulled this in?". The answer is the path from your direct dependency down to it, and the fix is usually to upgrade the top of that path.',
    skills: ['recursion', 'dependency-management'],
  }),
  parsonsEx({
    slug: 'parsons-resolve', title: 'Recursive resolution',
    prompt: 'Arrange the lines into `resolveTree(deps, registry, pick)`.',
    lines: [
      'function resolveTree(deps, registry, pick) {',
      '  const tree = {};',
      '  for (const [name, range] of Object.entries(deps)) {',
      '    const version = pick(name, range);',
      '    const childDeps = registry[name][version];',
      '    tree[name] = { version, dependencies: resolveTree(childDeps, registry, pick) };',
      '  }',
      '  return tree;',
      '}',
    ],
    distractors: ['    const childDeps = registry[name][range];'],
    hints: ['The registry is keyed by concrete versions, not ranges.'],
    explanation: 'Each range is resolved to a concrete version first, and that version\'s dependency map is resolved with the same function. The distractor looks up the registry by range, but the registry only has entries for exact versions.',
    skills: ['recursion', 'dependency-management'],
  }),
  spotEx({
    slug: 'spot-last-wins', title: 'The app gets the wrong debug',
    prompt: 'The app asks for `debug ^3.0.0`, but after this flat install runs, `installed.debug` is `2.6.9`, the version express wanted. Click the buggy line.',
    code: code`
      function flatInstall(deps, registry, pick) {
        const installed = {};
        const queue = Object.entries(deps);
        while (queue.length) {
          const [name, range] = queue.shift();
          const version = pick(name, range);
          if (installed[name] === version) continue;
          installed[name] = version;
          queue.push(...Object.entries(registry[name][version]));
        }
        return installed;
      }`,
    bugLines: [7],
    hints: ['What happens when a name is already installed with a *different* version?'],
    explanation: 'Line 7 only skips when the versions are equal, so a later, deeper requirement overwrites the earlier choice. The check should skip whenever the name is already installed (`if (name in installed) continue;`), so the first, shallowest requirement keeps the slot. The overwrite on line 8 is where the damage shows, but the faulty decision is on line 7.',
    skills: ['debugging', 'dependency-management'],
  }),
  fillEx({
    slug: 'fill-lookup', title: 'Node\'s upward lookup',
    prompt: 'A file at `node_modules/express/lib/router.js` runs `require("debug")`. Fill in the folders whose `node_modules` Node checks, in order. (Node skips a folder that is itself named `node_modules`.)',
    template: 'First:   ___/node_modules/debug\nThen:    ___/node_modules/debug\nFinally: node_modules/debug',
    blanks: [['node_modules/express/lib'], ['node_modules/express']],
    hints: ['Start from the folder that contains the file, then go up one folder at a time.'],
    explanation: 'Node tries `node_modules` inside the current folder, then in each parent, up to the filesystem root. That is why a copy nested under `express` shadows the top-level copy for express\'s own files, while your app\'s files only ever see the top-level one.',
  }),
  tested({
    slug: 'hoist-layout', title: 'Challenge: lay out node_modules', difficulty: 3,
    prompt: [
      'Export `hoistLayout(tree)`. Given a resolved tree, return the `node_modules` layout as an object mapping install paths to versions, like `{ "node_modules/express": "4.19.2", "node_modules/express/node_modules/debug": "2.6.9" }`.',
      'Rules, processed **breadth-first** (root dependencies first, each level in key order):',
      '- Root dependencies go to `node_modules/NAME`.',
      '- For a dependency of a package installed at path `P`, do Node\'s lookup from `P`: check `P/node_modules/NAME`, then the same under each ancestor package path, then `node_modules/NAME`.',
      '- If the **nearest** existing entry has the same version, it is shared: add nothing (and do not process its children again).',
      '- If the nearest existing entry has a different version, install at `P/node_modules/NAME`.',
      '- If nothing exists on the lookup path, hoist it to `node_modules/NAME`.',
    ].join('\n'),
    fn: 'hoistLayout', params: 'tree',
    sol: code`
      export function hoistLayout(tree) {
        const layout = {};
        const queue = [];
        for (const [name, node] of Object.entries(tree)) {
          layout['node_modules/' + name] = node.version;
          queue.push(['node_modules/' + name, node]);
        }
        // Candidate install paths for NAME as seen from package path P, nearest first.
        const lookup = (path, name) => {
          const parts = path.split('/node_modules/');
          const out = [];
          for (let i = parts.length; i >= 1; i--) out.push(parts.slice(0, i).join('/node_modules/') + '/node_modules/' + name);
          out.push('node_modules/' + name);
          return out;
        };
        while (queue.length) {
          const [path, node] = queue.shift();
          for (const [name, child] of Object.entries(node.dependencies)) {
            const nearest = lookup(path, name).find((p) => p in layout);
            if (nearest && layout[nearest] === child.version) continue;
            const target = nearest ? path + '/node_modules/' + name : 'node_modules/' + name;
            layout[target] = child.version;
            queue.push([target, child]);
          }
        }
        return layout;
      }`,
    tests: [
      ['shared versions are hoisted once', `assert.deepStrictEqual(mod.hoistLayout(${JSON.stringify(SMALL_TREE)}), { 'node_modules/a': '1.0.0', 'node_modules/b': '1.0.0', 'node_modules/c': '1.4.0' });`],
      ['conflicts nest under their parent', `assert.deepStrictEqual(mod.hoistLayout(${JSON.stringify(TREE)}), {
  'node_modules/express': '4.19.2', 'node_modules/debug': '3.2.7', 'node_modules/body': '1.3.1',
  'node_modules/express/node_modules/debug': '2.6.9', 'node_modules/ms': '2.1.3',
  'node_modules/body/node_modules/debug': '2.6.9',
  'node_modules/express/node_modules/debug/node_modules/ms': '2.0.0',
  'node_modules/body/node_modules/debug/node_modules/ms': '2.0.0',
});`],
      ['a nested copy is reused by its own subtree', `const tree = { x: { version: '1.0.0', dependencies: { y: { version: '1.0.0', dependencies: { z: { version: '1.0.0', dependencies: {} } } }, z: { version: '1.0.0', dependencies: {} } } }, z: { version: '2.0.0', dependencies: {} } };
assert.deepStrictEqual(mod.hoistLayout(tree), { 'node_modules/x': '1.0.0', 'node_modules/z': '2.0.0', 'node_modules/y': '1.0.0', 'node_modules/x/node_modules/z': '1.0.0', 'node_modules/y/node_modules/z': '1.0.0' });`],
      ['empty tree', `assert.deepStrictEqual(mod.hoistLayout({}), {});`],
    ],
    hints: ['Use a queue of `[installPath, node]` pairs, seeded with the root dependencies.', 'Build the lookup list by splitting the path on `/node_modules/` and dropping one segment at a time.', 'Only the nearest existing entry matters: Node stops at the first folder it finds.'],
    why: 'This is a simplified version of how npm builds `node_modules`: hoist everything it can so packages are shared, and nest only where a conflicting version already occupies the slot Node would find. The third test shows a subtle point: `y` sits at the top level, so from `y` the nearest `z` is the top-level `2.0.0`, and `y` needs its own nested copy even though `x` has one.',
    skills: ['dependency-management', 'module-resolution'],
  }),
  drill({
    slug: 'duplicate-report', title: 'Find duplicated packages',
    prompt: 'Your bundle size jumped and you suspect duplicate copies. Export `duplicateReport(tree)` returning one line per package name that appears with **two or more different versions** anywhere in the tree: `"NAME: V1, V2"`, versions in ascending numeric order, lines sorted by name.',
    fn: 'duplicateReport', params: 'tree',
    sol: code`
      export function duplicateReport(tree) {
        const versions = new Map();
        const walk = (t) => {
          for (const [name, node] of Object.entries(t)) {
            if (!versions.has(name)) versions.set(name, new Set());
            versions.get(name).add(node.version);
            walk(node.dependencies);
          }
        };
        walk(tree);
        const byNum = (a, b) => {
          const x = a.split('.').map(Number), y = b.split('.').map(Number);
          return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
        };
        return [...versions]
          .filter(([, set]) => set.size > 1)
          .map(([name, set]) => name + ': ' + [...set].sort(byNum).join(', '))
          .sort();
      }`,
    cases: [
      [[TREE], ['debug: 2.6.9, 3.2.7', 'ms: 2.0.0, 2.1.3']],
      [[SMALL_TREE], []],
      [[{ z: { version: '1.10.0', dependencies: { q: { version: '1.0.0', dependencies: { z: { version: '1.9.0', dependencies: {} } } } } } }], ['z: 1.9.0, 1.10.0']],
    ],
    hints: ['Collect a `Set` of versions per name while walking the tree.', 'Sort versions numerically, not as strings: `1.9.0` comes before `1.10.0`.'],
    why: 'Duplicates are harmless for correctness in Node, but they cost disk space and, in front-end bundles, download size. Some libraries also break when two copies exist (for example two copies of a framework). This is the report `npm dedupe` or `npm ls` helps you act on, and it looks at the same tree from the opposite side of the layout challenge.',
    skills: ['dependency-management', 'data-transformation'],
    reviewOf: `${C}/dep-trees/hoist-layout`,
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const lockfiles = lesson('lockfiles', 'Lockfiles and Reproducible Installs', `
## Freezing the tree

Ranges make installs **drift**: \`^1.2.0\` resolves to whatever is newest *today*. Two developers, or your laptop and CI, can end up with different trees from the same \`package.json\`. A lockfile (\`package-lock.json\`, \`yarn.lock\`, \`pnpm-lock.yaml\`) records the exact result of resolution:

\`\`\`json
"node_modules/ms": {
  "version": "2.1.3",
  "resolved": "https://registry.npmjs.org/ms/-/ms-2.1.3.tgz",
  "integrity": "sha512-6FlzubTLZG3J2a/NVCAleEhjzq5oxgHyaCU9yYXvcLsvoVaHJq/s5xXI6/XXP6tz7R9xAOtHnSO/tXtF3WRTlA=="
}
\`\`\`

- \`version\`: the exact version chosen.
- \`resolved\`: where the tarball came from.
- \`integrity\`: a hash of the tarball. If the downloaded bytes hash differently, the install fails.

### Worked example: install vs ci

1. \`npm install\` reads \`package.json\` and the lockfile. If the lockfile still satisfies every range, it installs exactly what is locked. If you added or changed a dependency, it re-resolves that part and **updates** the lockfile.
2. \`npm ci\` never changes the lockfile. If \`package.json\` and the lockfile disagree (a range the locked version does not satisfy, or a dependency missing from the lock), it **fails**. It also deletes \`node_modules\` first. That is what you want in CI: the exact tree that was reviewed, or a loud error.
3. \`npm update\` deliberately re-resolves within your ranges and writes the new versions to the lockfile.

### Reviewing a lockfile diff

Lockfile changes are code changes: they decide what runs. In a pull request, look for:

- unexpected **major** upgrades or downgrades;
- a changed \`integrity\` with **no version change** (the same version should always have the same bytes);
- a \`resolved\` URL pointing at an unexpected host.

### Common mistakes

- Not committing the lockfile for an application. Every deploy then installs a different tree.
- Running \`npm install\` in CI. It can silently rewrite the lockfile instead of failing.
- Resolving merge conflicts in the lockfile by hand. Regenerate it with \`npm install\` instead.
- Rubber-stamping lockfile diffs because they are long.
`, [
  quiz({
    slug: 'quiz-ci-vs-install',
    prompt: '`package.json` says `"zod": "^3.23.0"` but the lockfile has `zod@3.20.0`. What does `npm ci` do?',
    options: ['Fails, because the lockfile is out of sync with package.json', 'Installs 3.20.0 anyway', 'Installs the newest 3.x and rewrites the lockfile to match package.json', 'Ignores the lockfile and warns'],
    answer: 0,
    hints: ['`npm ci` never modifies the lockfile.'],
    explanation: '`3.20.0` does not satisfy `^3.23.0`, so the lockfile no longer describes a valid install. `npm ci` refuses to guess and fails, which tells you to run `npm install` locally and commit the updated lockfile.',
  }),
  outputEx({
    slug: 'out-drift',
    prompt: 'This simulates resolving `^1.2.0` on two different days. Predict the output.',
    code: code`
      const newest = (versions, major) =>
        versions.filter((v) => v.startsWith(major + '.')).sort((a, b) => Number(a.split('.')[1]) - Number(b.split('.')[1])).pop();
      const monday = ['1.2.0', '1.3.0', '2.0.0'];
      const tuesday = [...monday, '1.4.0'];
      console.log('Monday:', newest(monday, 1));
      console.log('Tuesday:', newest(tuesday, 1));
      const lock = { pkg: newest(monday, 1) };
      console.log('With lockfile:', lock.pkg);`,
    hints: ['`2.0.0` is outside the caret range.'],
    explanation: 'On Monday the newest 1.x is `1.3.0`. A `1.4.0` publish on Tuesday changes what the same range resolves to. The lockfile keeps recording `1.3.0` until someone deliberately updates it.',
  }),
  flashcard({
    slug: 'card-integrity',
    front: 'What does the `integrity` field in a lockfile protect against?',
    back: 'Getting different bytes than were locked. It stores a hash (like `sha512-...`) of the tarball; npm recomputes it on download and fails on a mismatch.',
    explanation: 'It catches corrupted downloads, a compromised mirror, or a republished tarball. It cannot tell you whether the original package was safe.',
  }),
  stepsEx({
    slug: 'worked-lock-review',
    title: 'Reviewing a lockfile diff',
    prompt: 'A pull request titled "fix typo in README" also changes these lockfile entries:\n\n```text\nlodash   4.17.20 -> 4.17.21\nchalk    4.1.2   -> 5.3.0\nleft-pad 1.3.0   -> 1.3.0  (integrity changed)\n```',
    steps: [
      { text: 'Start with the version changes. `lodash 4.17.20 -> 4.17.21` changes only the patch number.',
        question: 'How risky is the lodash change?', options: ['Low: a patch release should be a bug fix', 'High: any change is a breaking change', 'Cannot tell without checking the integrity hash'], answer: 0 },
      { text: 'A patch bump is the lowest-risk change, and lodash 4.17.21 is a well-known security fix. Next, `chalk 4.1.2 -> 5.3.0` changes the major number.',
        question: 'What should you check for chalk?', options: ['Nothing, majors are routine', 'The changelog for breaking changes (chalk 5 is ESM-only)', 'Only the file size'], answer: 1 },
      { text: 'A major upgrade can break code. chalk 5 dropped CommonJS support, so `require("chalk")` would fail. A README typo fix has no reason to include it. Now `left-pad`: same version, different integrity.',
        question: 'Why is that suspicious?', options: ['It is normal after every install', 'A published version\'s bytes never change, so a new hash means different contents', 'It means the package was deprecated'], answer: 1 },
      { text: 'The registry does not allow a version to be overwritten, so the same version should always hash the same. A different hash means a different source or tampering. Review result: ask the author to drop the unrelated lockfile changes, and investigate `left-pad` before merging.' },
    ],
    hints: ['Classify each change: patch, minor, major, or same version.'],
    explanation: 'Reading a lockfile diff is a quick triage: patches are cheap, majors need a reason, and an integrity change without a version change is a red flag. Unrelated lockfile churn in a small PR is itself a reason to ask questions.',
  }),
  drill({
    slug: 'lock-diff', title: 'Diff two lockfiles',
    prompt: 'Export `lockDiff(before, after)`. Both map package names to versions. Return `{ added, removed, changed }`: `added` and `removed` as sorted `"name@version"` strings, `changed` as sorted `"name: OLD -> NEW"` strings.',
    fn: 'lockDiff', params: 'before, after',
    sol: code`
      export function lockDiff(before, after) {
        const added = [], removed = [], changed = [];
        for (const [name, v] of Object.entries(after)) {
          if (!(name in before)) added.push(name + '@' + v);
          else if (before[name] !== v) changed.push(name + ': ' + before[name] + ' -> ' + v);
        }
        for (const [name, v] of Object.entries(before)) if (!(name in after)) removed.push(name + '@' + v);
        return { added: added.sort(), removed: removed.sort(), changed: changed.sort() };
      }`,
    cases: [
      [[{ ms: '2.0.0', debug: '2.6.9' }, { ms: '2.1.3', debug: '2.6.9', chalk: '5.3.0' }], { added: ['chalk@5.3.0'], removed: [], changed: ['ms: 2.0.0 -> 2.1.3'] }],
      [[{ a: '1.0.0', b: '1.0.0' }, {}], { added: [], removed: ['a@1.0.0', 'b@1.0.0'], changed: [] }],
      [[{ z: '1.0.0', y: '2.0.0' }, { z: '0.9.0', y: '2.1.0', x: '1.0.0' }], { added: ['x@1.0.0'], removed: [], changed: ['y: 2.0.0 -> 2.1.0', 'z: 1.0.0 -> 0.9.0'] }],
      [[{ a: '1.0.0' }, { a: '1.0.0' }], { added: [], removed: [], changed: [] }],
    ],
    hints: ['Walk `after` for additions and changes, then `before` for removals.', "A name only in `after` is added, a name in both with different versions is `name: OLD -> NEW`, and a name only in `before` is removed. Sort each of the three lists before returning."],
    why: 'A lockfile diff boils down to three sets: new packages, gone packages, and version moves. Sorting makes the output stable no matter how the files were ordered, which keeps review tools and tests predictable.',
    skills: ['dependency-management', 'data-transformation'],
  }),
  tested({
    slug: 'lock-in-sync', title: 'Would npm ci accept this lockfile?',
    prompt: [
      'Export `lockProblems(pkg, lock, satisfies)`. `lock` maps names to locked versions. `satisfies(version, range)` is provided by the caller.',
      'Check every entry of `pkg.dependencies` then `pkg.devDependencies` (key order) and return the problems:',
      '- `"NAME is missing from the lockfile"` if it is not in `lock`;',
      '- `"NAME@LOCKED does not satisfy RANGE"` if the locked version is outside the range.',
      'Return `[]` when `npm ci` would accept it.',
    ].join('\n'),
    fn: 'lockProblems', params: 'pkg, lock, satisfies',
    pre: REG_PRE,
    sol: code`
      export function lockProblems(pkg, lock, satisfies) {
        const problems = [];
        const wanted = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
        for (const [name, range] of Object.entries(wanted)) {
          if (!(name in lock)) problems.push(name + ' is missing from the lockfile');
          else if (!satisfies(lock[name], range)) problems.push(name + '@' + lock[name] + ' does not satisfy ' + range);
        }
        return problems;
      }`,
    tests: [
      ['an in-sync lockfile', `assert.deepStrictEqual(mod.lockProblems({ dependencies: { zod: '^3.20.0' }, devDependencies: { vitest: '~1.6.0' } }, { zod: '3.23.8', vitest: '1.6.1', ms: '2.1.3' }, satisfies), []);`],
      ['range bumped in package.json', `assert.deepStrictEqual(mod.lockProblems({ dependencies: { zod: '^3.23.0' } }, { zod: '3.20.0' }, satisfies), ['zod@3.20.0 does not satisfy ^3.23.0']);`],
      ['new dependency not installed yet', `assert.deepStrictEqual(mod.lockProblems({ dependencies: { pino: '^9.0.0', zod: '^3.0.0' }, devDependencies: { tsx: '^4.0.0' } }, { zod: '3.1.0' }, satisfies), ['pino is missing from the lockfile', 'tsx is missing from the lockfile']);`],
      ['uses the provided satisfies', `const calls = []; const spy = (v, r) => { calls.push(v + ' ' + r); return true; }; mod.lockProblems({ dependencies: { a: '^1.0.0' } }, { a: '1.2.0' }, spy); assert.deepStrictEqual(calls, ['1.2.0 ^1.0.0']);`],
    ],
    hints: ['Merge the two dependency sections, then check each entry.', 'Call the `satisfies` you were given; do not write your own.'],
    why: 'This is the check that makes `npm ci` fail fast: the lockfile must still describe a valid answer to `package.json`. Taking `satisfies` as a parameter keeps the function focused on the lockfile logic and lets tests swap in a spy, a small example of dependency injection.',
    skills: ['dependency-management', 'crud-validation'],
    reviewOf: `${C}/lockfiles/review-lock-diff`,
  }),
  tested({
    slug: 'verify-integrity', title: 'Verify a tarball\'s integrity',
    prompt: [
      'Export `verifyIntegrity(content, integrity)`. `integrity` is one or more space-separated entries like `"sha512-<base64 digest>"` (algorithms: `sha256`, `sha384`, `sha512`). Hash `content` (a string) with each listed algorithm using `node:crypto`, and return `true` if **any** entry matches, `false` otherwise.',
      'Unknown algorithms are skipped. An empty integrity string returns `false`.',
    ].join('\n\n'),
    fn: 'verifyIntegrity', params: 'content, integrity',
    starter: "import { createHash } from 'node:crypto';\n\nexport function verifyIntegrity(content, integrity) {\n  // your code here\n}\n",
    sol: code`
      import { createHash } from 'node:crypto';
      export function verifyIntegrity(content, integrity) {
        return integrity.split(/\\s+/).filter(Boolean).some((entry) => {
          const dash = entry.indexOf('-');
          const algo = entry.slice(0, dash);
          if (!['sha256', 'sha384', 'sha512'].includes(algo)) return false;
          return createHash(algo).update(content).digest('base64') === entry.slice(dash + 1);
        });
      }`,
    tests: [
      ['matching sha512', `assert.equal(mod.verifyIntegrity('hello tarball', 'sha512-0q9ZGoqLAddm7LcomWbwvXr3Kgi0nRCnmc+LmXaMR9F05MianNOu7IkPfLvRm5mziZRllAcWuQLV/j+blPf2ow=='), true);`],
      ['tampered content fails', `assert.equal(mod.verifyIntegrity('tampered', 'sha512-0q9ZGoqLAddm7LcomWbwvXr3Kgi0nRCnmc+LmXaMR9F05MianNOu7IkPfLvRm5mziZRllAcWuQLV/j+blPf2ow=='), false);`],
      ['any listed entry may match', `assert.equal(mod.verifyIntegrity('hello tarball', 'sha512-AAAA sha256-SXlR9LO2n0O+PQYiIX2iKMd/MSWh4gs5dyTeTsYepPs='), true);`],
      ['unknown algorithms and empty input', `assert.equal(mod.verifyIntegrity('hello tarball', 'md5-abc'), false); assert.equal(mod.verifyIntegrity('hello tarball', ''), false);`],
    ],
    hints: ['Split on whitespace, then split each entry at the first `-`.', '`createHash(algo).update(content).digest("base64")` gives the digest to compare.'],
    why: 'This is Subresource Integrity, the same format browsers use for `<script integrity>`. npm stores it per package so the bytes installed in CI are provably the bytes that were locked. Splitting at the first dash matters because base64 digests can themselves contain characters like `+` and `/`.',
    skills: ['dependency-management'],
  }),
  tested({
    slug: 'audit-lock', title: 'A tiny npm audit',
    prompt: [
      'Export `auditLock(lock, advisories, satisfies)`. `lock` maps names to versions. Each advisory is `{ id, name, range, severity }` where `range` is the vulnerable range and severity is `critical`, `high`, `moderate`, or `low`.',
      'Return `{ id, name, version, severity }` for every advisory whose package is locked at a version inside its range, sorted by severity (critical first), then name, then id.',
    ].join('\n\n'),
    fn: 'auditLock', params: 'lock, advisories, satisfies',
    pre: REG_PRE,
    sol: code`
      export function auditLock(lock, advisories, satisfies) {
        const rank = { critical: 0, high: 1, moderate: 2, low: 3 };
        return advisories
          .filter((a) => a.name in lock && satisfies(lock[a.name], a.range))
          .map((a) => ({ id: a.id, name: a.name, version: lock[a.name], severity: a.severity }))
          .sort((x, y) => rank[x.severity] - rank[y.severity] || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0) || x.id - y.id);
      }`,
    tests: [
      ['finds and orders vulnerabilities', `const lock = { lodash: '4.17.20', minimist: '1.2.5', ms: '2.1.3', axios: '0.21.0' };
const adv = [
  { id: 3, name: 'minimist', range: '<1.2.6', severity: 'moderate' },
  { id: 1, name: 'lodash', range: '<4.17.21', severity: 'high' },
  { id: 7, name: 'axios', range: '>=0.8.1 <0.21.1', severity: 'high' },
  { id: 9, name: 'ms', range: '<2.0.0', severity: 'critical' },
  { id: 2, name: 'react', range: '<16.0.0', severity: 'critical' },
];
assert.deepStrictEqual(mod.auditLock(lock, adv, satisfies), [
  { id: 7, name: 'axios', version: '0.21.0', severity: 'high' },
  { id: 1, name: 'lodash', version: '4.17.20', severity: 'high' },
  { id: 3, name: 'minimist', version: '1.2.5', severity: 'moderate' },
]);`],
      ['same package, several advisories', `const r = mod.auditLock({ x: '1.0.0' }, [{ id: 5, name: 'x', range: '<2.0.0', severity: 'low' }, { id: 4, name: 'x', range: '<1.5.0', severity: 'low' }, { id: 6, name: 'x', range: '<1.0.0', severity: 'critical' }], satisfies); assert.deepStrictEqual(r.map((f) => f.id), [4, 5]);`],
      ['clean lockfile', `assert.deepStrictEqual(mod.auditLock({ lodash: '4.17.21' }, [{ id: 1, name: 'lodash', range: '<4.17.21', severity: 'high' }], satisfies), []);`],
    ],
    hints: ['Filter, map, then sort.', 'A severity rank object turns names into sortable numbers.'],
    why: '`npm audit` is this join: locked versions against a database of vulnerable ranges. It runs on the lockfile, not `package.json`, because only the lockfile says what is actually installed, transitive packages included. Sorting by severity puts what matters first.',
    skills: ['dependency-management', 'data-transformation'],
  }),
  tested({
    slug: 'outdated', title: 'Current, wanted, latest',
    prompt: [
      'Like `npm outdated`, export `outdated(deps, lock, published, satisfies)`. `deps` maps names to ranges, `lock` maps names to installed versions, and `published[name]` lists that package\'s published versions (any order).',
      'For each dependency (sorted by name) return `{ name, current, wanted, latest }`, where `wanted` is the highest release satisfying the range and `latest` the highest release overall (ignore versions with `-`). Only include rows where `current !== latest`.',
    ].join('\n\n'),
    fn: 'outdated', params: 'deps, lock, published, satisfies',
    pre: REG_PRE,
    sol: code`
      export function outdated(deps, lock, published, satisfies) {
        const nums = (v) => v.split('.').map(Number);
        const cmp = (a, b) => { const x = nums(a), y = nums(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
        const max = (list) => list.reduce((best, v) => (best === null || cmp(v, best) > 0 ? v : best), null);
        return Object.keys(deps).sort().map((name) => {
          const releases = (published[name] ?? []).filter((v) => !v.includes('-'));
          return { name, current: lock[name], wanted: max(releases.filter((v) => satisfies(v, deps[name]))), latest: max(releases) };
        }).filter((row) => row.current !== row.latest);
      }`,
    tests: [
      ['wanted vs latest', `const rows = mod.outdated({ zod: '^3.20.0', chalk: '^4.1.0', ms: '^2.1.0' }, { zod: '3.20.2', chalk: '4.1.2', ms: '2.1.3' }, { zod: ['3.20.2', '3.23.8', '3.9.0', '4.0.0-beta.1'], chalk: ['4.1.2', '5.3.0'], ms: ['2.1.3', '2.0.0'] }, satisfies);
assert.deepStrictEqual(rows, [
  { name: 'chalk', current: '4.1.2', wanted: '4.1.2', latest: '5.3.0' },
  { name: 'zod', current: '3.20.2', wanted: '3.23.8', latest: '3.23.8' },
]);`],
      ['numeric comparison', `assert.deepStrictEqual(mod.outdated({ a: '~1.2.0' }, { a: '1.2.3' }, { a: ['1.2.3', '1.2.10', '1.10.0'] }, satisfies), [{ name: 'a', current: '1.2.3', wanted: '1.2.10', latest: '1.10.0' }]);`],
      ['everything current', `assert.deepStrictEqual(mod.outdated({ a: '^1.0.0' }, { a: '1.0.0' }, { a: ['1.0.0'] }, satisfies), []);`],
    ],
    hints: ['Filter out prereleases first, then compute two maxima: one over matching versions, one over all.', 'Compare versions numerically.'],
    why: '"Wanted" is what `npm update` would move you to without touching `package.json`; "latest" may need a range change, usually because it is a new major. Seeing both tells you whether an upgrade is routine or needs a changelog read.',
    skills: ['semver', 'dependency-management'],
  }),
  matchEx({
    slug: 'match-npm-commands',
    prompt: 'Match each npm command with what it does.',
    pairs: [
      ['`npm ci`', 'Clean install exactly from the lockfile; fails if out of sync'],
      ['`npm install`', 'Installs and updates the lockfile when package.json changed'],
      ['`npm update`', 'Moves packages to the newest versions their ranges allow'],
      ['`npm audit`', 'Checks locked versions against known vulnerabilities'],
      ['`npm dedupe`', 'Reduces duplicate copies by hoisting shared versions'],
      ['`npm explain <pkg>`', 'Shows which dependency paths pulled a package in'],
    ],
    hints: ['Which one would you run in CI?'],
    explanation: 'In CI you want `npm ci` for an exact, reviewed tree. Locally, `npm install` and `npm update` are how the lockfile changes on purpose; `audit`, `dedupe`, and `explain` inspect and tidy the tree you have.',
  }),
  parsonsEx({
    slug: 'parsons-lock-diff', title: 'Find changed versions',
    prompt: 'Arrange the lines so `changedPackages(before, after)` returns `"name: OLD -> NEW"` for every package whose version changed.',
    lines: [
      'function changedPackages(before, after) {',
      '  const out = [];',
      '  for (const [name, version] of Object.entries(after)) {',
      '    if (name in before && before[name] !== version) {',
      '      out.push(`${name}: ${before[name]} -> ${version}`);',
      '    }',
      '  }',
      '  return out.sort();',
      '}',
    ],
    distractors: ['    if (before[name] !== version) {'],
    hints: ['A package that is new in `after` was added, not changed.'],
    explanation: 'The loop walks the new lockfile and reports a change only when the package existed before with a different version. The distractor forgets the `in` check, so newly added packages would be reported as changed from `undefined`.',
    skills: ['dependency-management'],
  }),
  spotEx({
    slug: 'spot-integrity-hex', title: 'Every install fails integrity',
    prompt: 'After switching to this verifier, every package fails with "integrity mismatch", even freshly published ones whose `sha512-...` value is definitely correct. Click the buggy line.',
    code: code`
      import { createHash } from 'node:crypto';
      function verify(content, integrity) {
        const dash = integrity.indexOf('-');
        const algo = integrity.slice(0, dash);
        const expected = integrity.slice(dash + 1);
        const actual = createHash(algo).update(content).digest('hex');
        if (actual !== expected) throw new Error('integrity mismatch');
        return true;
      }`,
    bugLines: [6],
    hints: ['What encoding do the digests in a lockfile use?'],
    explanation: 'Lockfile integrity values are base64 (SRI format), but line 6 produces a hex digest, so the strings can never be equal. Using `.digest("base64")` fixes it. The error is thrown on line 7, but the cause is the encoding on line 6.',
    skills: ['debugging', 'dependency-management'],
  }),
  tested({
    slug: 'review-lock-diff', title: 'Challenge: a lockfile review bot', difficulty: 3,
    prompt: [
      'Export `reviewLockDiff(before, after)`. Each lockfile maps names to `{ version, resolved, integrity }` (versions are releases). Return review lines for packages sorted by name, in this format:',
      '- `"added NAME@V"` / `"removed NAME@V"`;',
      '- `"upgraded NAME A -> B (KIND)"` where KIND is `major`, `minor`, or `patch` (the first part that differs), or `"downgraded NAME A -> B"`;',
      '- `"WARNING integrity changed for NAME@V"` when the version is the same but `integrity` differs;',
      '- `"WARNING NAME now resolves from HOST"` when the host of the `resolved` URL changed (check this for every package present in both, after its version line).',
      'Packages with no change produce no lines.',
    ].join('\n'),
    fn: 'reviewLockDiff', params: 'before, after',
    sol: code`
      export function reviewLockDiff(before, after) {
        const lines = [];
        const names = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
        for (const name of names) {
          const a = before[name], b = after[name];
          if (!a) { lines.push('added ' + name + '@' + b.version); continue; }
          if (!b) { lines.push('removed ' + name + '@' + a.version); continue; }
          if (a.version !== b.version) {
            const x = a.version.split('.').map(Number), y = b.version.split('.').map(Number);
            const i = [0, 1, 2].find((k) => x[k] !== y[k]);
            if (y[i] > x[i]) lines.push('upgraded ' + name + ' ' + a.version + ' -> ' + b.version + ' (' + ['major', 'minor', 'patch'][i] + ')');
            else lines.push('downgraded ' + name + ' ' + a.version + ' -> ' + b.version);
          } else if (a.integrity !== b.integrity) {
            lines.push('WARNING integrity changed for ' + name + '@' + b.version);
          }
          const hostA = new URL(a.resolved).host, hostB = new URL(b.resolved).host;
          if (hostA !== hostB) lines.push('WARNING ' + name + ' now resolves from ' + hostB);
        }
        return lines;
      }`,
    tests: [
      ['version changes', `const R = (n, v) => ({ version: v, resolved: 'https://registry.npmjs.org/' + n + '/-/' + n + '-' + v + '.tgz', integrity: 'sha512-' + n + v });
assert.deepStrictEqual(mod.reviewLockDiff(
  { lodash: R('lodash', '4.17.20'), chalk: R('chalk', '4.1.2'), zod: R('zod', '3.23.0'), ms: R('ms', '2.1.3'), old: R('old', '1.0.0'), pino: R('pino', '9.1.0') },
  { lodash: R('lodash', '4.17.21'), chalk: R('chalk', '5.3.0'), zod: R('zod', '3.10.0'), ms: R('ms', '2.1.3'), pino: R('pino', '9.2.0'), tsx: R('tsx', '4.7.0') }),
  ['upgraded chalk 4.1.2 -> 5.3.0 (major)', 'upgraded lodash 4.17.20 -> 4.17.21 (patch)', 'removed old@1.0.0', 'upgraded pino 9.1.0 -> 9.2.0 (minor)', 'added tsx@4.7.0', 'downgraded zod 3.23.0 -> 3.10.0']);`],
      ['integrity change without a version change', `const e = (i) => ({ version: '1.3.0', resolved: 'https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz', integrity: i });
assert.deepStrictEqual(mod.reviewLockDiff({ 'left-pad': e('sha512-AAA') }, { 'left-pad': e('sha512-BBB') }), ['WARNING integrity changed for left-pad@1.3.0']);`],
      ['resolved host changes', `const b = { x: { version: '1.0.0', resolved: 'https://registry.npmjs.org/x/-/x-1.0.0.tgz', integrity: 'sha512-1' } };
const a = { x: { version: '1.0.1', resolved: 'https://npm.evil.example/x/-/x-1.0.1.tgz', integrity: 'sha512-2' } };
assert.deepStrictEqual(mod.reviewLockDiff(b, a), ['upgraded x 1.0.0 -> 1.0.1 (patch)', 'WARNING x now resolves from npm.evil.example']);
assert.deepStrictEqual(mod.reviewLockDiff(b, b), []);`],
      ['numeric comparison for kinds', `const r = (v) => ({ version: v, resolved: 'https://registry.npmjs.org/a.tgz', integrity: 'i' + v });
assert.deepStrictEqual(mod.reviewLockDiff({ a: r('1.9.0') }, { a: r('1.10.0') }), ['upgraded a 1.9.0 -> 1.10.0 (minor)']);`],
    ],
    hints: ['Take the union of names, sort it, and handle added, removed, then present-in-both.', 'Find the index of the first differing part to choose `major`, `minor`, or `patch`.', '`new URL(resolved).host` gives the host.'],
    why: 'Automating the boring part of a lockfile review lets humans spend attention on the lines that matter: majors, downgrades, and the two supply-chain red flags. Same-version integrity changes and new hosts are how tampered or substituted packages show up, and both are invisible if you only read version numbers.',
    skills: ['dependency-management', 'semver'],
  }),
  tested({
    slug: 'pin-from-lock', title: 'Pin direct dependencies from the lockfile',
    prompt: [
      'Some teams pin exact versions in `package.json`. Export `pinFromLock(pkg, lock)` returning a **new** manifest where every range in `dependencies` and `devDependencies` is replaced by the exact locked version. Leave other fields and sections untouched.',
      'If a dependency is missing from `lock`, throw an `Error` with the message `"NAME is not in the lockfile"`. Do not mutate `pkg`.',
    ].join('\n\n'),
    fn: 'pinFromLock', params: 'pkg, lock',
    sol: code`
      export function pinFromLock(pkg, lock) {
        const pin = (section) => {
          if (!section) return section;
          const out = {};
          for (const name of Object.keys(section)) {
            if (!(name in lock)) throw new Error(name + ' is not in the lockfile');
            out[name] = lock[name];
          }
          return out;
        };
        const next = { ...pkg };
        if (pkg.dependencies) next.dependencies = pin(pkg.dependencies);
        if (pkg.devDependencies) next.devDependencies = pin(pkg.devDependencies);
        return next;
      }`,
    tests: [
      ['pins both sections', `const pkg = { name: 'app', dependencies: { zod: '^3.0.0' }, devDependencies: { vitest: '~1.6.0' }, peerDependencies: { react: '>=18' } };
const out = mod.pinFromLock(pkg, { zod: '3.23.8', vitest: '1.6.1', react: '18.3.1' });
assert.deepStrictEqual(out, { name: 'app', dependencies: { zod: '3.23.8' }, devDependencies: { vitest: '1.6.1' }, peerDependencies: { react: '>=18' } });
assert.equal(pkg.dependencies.zod, '^3.0.0');`],
      ['missing lock entry throws', `assert.throws(() => mod.pinFromLock({ dependencies: { pino: '^9.0.0' } }, {}), /pino is not in the lockfile/);`],
      ['no sections is fine', `assert.deepStrictEqual(mod.pinFromLock({ name: 'x' }, {}), { name: 'x' });`],
    ],
    hints: ['Build new section objects; spread the manifest into a new object.', "For each of the two sections, map every name to `lock[name]`, throwing `new Error(name + ' is not in the lockfile')` (use the exact message from the prompt) when it is missing. Return `{ ...pkg, dependencies, devDependencies }` and leave the input alone."],
    why: 'Pinning trades automatic patch updates for total predictability of direct dependencies; transitive ones are still controlled by the lockfile. The function builds new objects instead of editing the input, so a caller can diff the old and new manifests.',
    skills: ['dependency-management', 'immutability'],
  }),
]);

export default module_('dependencies', 'Dependency Trees & Lockfiles', [depTrees, lockfiles]);
