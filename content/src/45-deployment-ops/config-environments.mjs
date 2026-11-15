import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_ops.mjs';

const M = 'config-environments';

// Shared solution fragments (pasted into several solutions so each file stands alone).
const TO_PATH = code`
  function toPath(key, prefix) {
    return key.slice(prefix.length).split('__').map((seg) => seg.toLowerCase().replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase()));
  }
`;

const COERCE = code`
  function coerceLike(raw, fallback, key) {
    if (typeof fallback === 'number') {
      const n = Number(raw);
      if (raw.trim() === '' || !Number.isFinite(n)) throw new TypeError(key + ': expected a number, got "' + raw + '"');
      return n;
    }
    if (typeof fallback === 'boolean') {
      const v = raw.trim().toLowerCase();
      if (['true', '1', 'yes', 'on'].includes(v)) return true;
      if (['false', '0', 'no', 'off'].includes(v)) return false;
      throw new TypeError(key + ': expected a boolean, got "' + raw + '"');
    }
    if (Array.isArray(fallback)) return raw.split(',').map((s) => s.trim()).filter(Boolean);
    if (typeof fallback === 'string') return raw;
    throw new TypeError(key + ': cannot set an object from a string');
  }
`;

// ---------- Lesson 1: config lives in the environment ----------

const twelveFactor = lesson('twelve-factor-config', 'Config lives in the environment', `
## What counts as config

The twelve-factor app methodology defines **config** as everything that is likely to vary between deploys of the same code: database URLs, credentials for outside services, the number of worker processes, the public hostname, feature switches. Code is what stays the same. A useful test: could you publish the repository today without leaking a single credential? If not, config is mixed into code.

Twelve-factor apps read config from **environment variables**. Every platform supports them, they never get committed by accident, and they are per process, so the same build can run as staging and as production with nothing changed except its environment.

Environment variables are a flat map of **strings**. Real apps want nested, typed settings, so a config loader does three jobs:

1. **Select and nest**: take variables with an app prefix and turn \`APP_DB__HOST\` into \`db.host\`. A double underscore separates levels; single underscores become camelCase.
2. **Coerce**: turn \`"8080"\` into \`8080\` and \`"false"\` into \`false\`, using the type of the default value as the guide.
3. **Layer**: start from defaults, then apply the environment, then explicit overrides, and remember where each final value came from.

### Worked example: from flat to nested

\`\`\`js
const env = { APP_PORT: '8080', APP_DB__POOL_SIZE: '10', PATH: '/usr/bin' };
const out = {};
for (const key of Object.keys(env).filter((k) => k.startsWith('APP_')).sort()) {
  const path = toPath(key, 'APP_');   // ['port'], then ['db', 'poolSize']
  let node = out;
  for (const p of path.slice(0, -1)) node = node[p] ??= {};
  node[path.at(-1)] = env[key];
}
// out = { db: { poolSize: '10' }, port: '8080' }
\`\`\`

\`PATH\` is skipped because it lacks the prefix. Sorting the keys makes the result the same on every machine. The values are still strings: coercion is a separate step.

### Common mistakes

- **Truthy strings.** \`Boolean("false")\` is \`true\`. Parse booleans from an explicit list of words.
- **Branching on the environment name** (\`if (env === 'production')\`) instead of reading a specific setting. Every new environment then needs a code change.
- **Logging the whole config**, credentials included. Redact before printing.
- **Silent typos.** \`APP_DB__HOTS\` is ignored unless the loader reports unknown keys.
`, [
  quiz({
    slug: 'quiz-what-is-config',
    prompt: 'Which of these belongs in config (environment variables) rather than in code?',
    options: [
      'The database URL for this particular deploy',
      'The list of HTTP routes the app serves',
      'The retry algorithm used for outgoing calls',
      'The SQL that creates the tables',
    ],
    answer: 0,
    hints: ['Which one would differ between staging and production while the code stays the same?'],
    explanation: 'Config is what varies between deploys of the same code. Staging and production run the same routes, algorithms, and schema, but they connect to different databases, so the URL is config.',
  }),
  outputEx({
    slug: 'output-string-flags',
    prompt: 'Environment variables are always strings. Predict exactly what this prints.',
    code: code`
      const env = { FEATURE_SEARCH: 'false', WORKERS: '4' };
      console.log(env.FEATURE_SEARCH ? 'search on' : 'search off');
      console.log(env.WORKERS + 1);
      console.log(env.FEATURE_SEARCH === 'true');
      console.log(Number(env.WORKERS) + 1);
    `,
    hints: ['Any non-empty string is truthy.', '`+` with a string concatenates.'],
    explanation: '`"false"` is a non-empty string, so it is truthy and search turns on. `"4" + 1` concatenates to `"41"`. Comparing against the word `"true"` gives the intended boolean, and `Number` converts before adding. This is why loaders coerce values explicitly.',
  }),
  stepsEx({
    slug: 'worked-env-to-nested',
    title: 'Turning env vars into a config object',
    prompt: 'Follow a loader as it converts a flat environment into nested config.',
    steps: [
      { text: 'Input: `{ APP_PORT: "8080", APP_DB__HOST: "db.internal", APP_DB__POOL_SIZE: "10", HOME: "/root" }` with prefix `APP_`.',
        question: 'Which keys does the loader keep?', options: ['The three that start with APP_', 'All four', 'Only APP_PORT, the one with a number'], answer: 0 },
      { text: 'It keeps `APP_PORT`, `APP_DB__HOST`, and `APP_DB__POOL_SIZE`. `HOME` belongs to the operating system, not the app. Stripping the prefix leaves `PORT`, `DB__HOST`, and `DB__POOL_SIZE`.',
        question: 'What path does `DB__POOL_SIZE` become?', options: ["['db', 'poolSize']", "['db', 'pool', 'size']", "['dbPoolSize']"], answer: 0 },
      { text: 'Double underscores split levels, so `DB__POOL_SIZE` becomes `DB` and `POOL_SIZE`. Each part is lowercased, and single underscores become camelCase: `[\'db\', \'poolSize\']`.',
        question: 'What is the type of `config.db.poolSize` after nesting?', options: ['string', 'number', 'boolean'], answer: 0 },
      { text: 'The result is `{ port: "8080", db: { host: "db.internal", poolSize: "10" } }`. Every value is still a string. A coercion step, guided by the defaults, turns `"10"` into `10` before the app uses it.' },
    ],
    hints: ['Look for the double underscore.'],
    explanation: 'Nesting and coercion are separate steps. Nesting only reshapes names; coercion needs to know the intended type, which comes from the default values.',
  }),
  fnEx({
    slug: 'env-key-to-path',
    title: 'Env var name to config path',
    difficulty: 1,
    prompt:
      'Export `envKeyToPath(key, prefix)`. If `key` does not start with `prefix`, or nothing is left after the prefix, return `null`. Otherwise strip the prefix, split on `"__"` (two underscores), lowercase each part, and turn remaining single underscores into camelCase.\n\n' +
      'Example: `envKeyToPath("APP_DB__POOL_SIZE", "APP_")` returns `["db", "poolSize"]`.',
    fn: 'envKeyToPath',
    cases: [
      { args: ['APP_DB__HOST', 'APP_'], expect: ['db', 'host'] },
      { args: ['APP_DB__POOL_SIZE', 'APP_'], expect: ['db', 'poolSize'] },
      { args: ['APP_PORT', 'APP_'], expect: ['port'] },
      { args: ['APP_HTTP__MAX_BODY_KB', 'APP_'], expect: ['http', 'maxBodyKb'] },
      { args: ['PATH', 'APP_'], expect: null },
      { args: ['APP_', 'APP_'], expect: null },
    ],
    starter: S('envKeyToPath(key, prefix)'),
    solution: code`
      export function envKeyToPath(key, prefix) {
        if (!key.startsWith(prefix)) return null;
        const rest = key.slice(prefix.length);
        if (!rest) return null;
        return rest.split('__').map((seg) => seg.toLowerCase().replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase()));
      }
    `,
    hints: ['Split on the double underscore before handling single ones.', 'A replace with a callback can uppercase the character after each `_`.'],
    explanation: 'Double underscores mark nesting and single underscores separate words, which is the common convention in config libraries. Returning `null` for foreign keys lets the caller filter them out cleanly.',
  }),
  codeEx({
    slug: 'env-to-nested',
    title: 'Nest a flat environment',
    prompt:
      'Export `envToNested(env, prefix)` that builds a nested object of **string** values from every key that starts with `prefix` (and has something after it). Use the path rules from the previous exercise.\n\n' +
      '- Process keys in sorted order so the result is deterministic.\n' +
      '- If a name is used both as a value and as a parent (for example `APP_DB` and `APP_DB__HOST`), throw an `Error` whose message contains `"conflict"` and the offending key.\n' +
      '- Ignore keys without the prefix.',
    starter: S('envToNested(env, prefix)'),
    solution: TO_PATH + '\n\n' + code`
      export function envToNested(env, prefix) {
        const out = {};
        const keys = Object.keys(env).filter((k) => k.startsWith(prefix) && k.length > prefix.length).sort();
        for (const key of keys) {
          const path = toPath(key, prefix);
          let node = out;
          for (const p of path.slice(0, -1)) {
            if (node[p] === undefined) node[p] = {};
            else if (typeof node[p] !== 'object') throw new Error('config conflict at ' + key);
            node = node[p];
          }
          const leaf = path[path.length - 1];
          if (typeof node[leaf] === 'object') throw new Error('config conflict at ' + key);
          node[leaf] = env[key];
        }
        return out;
      }
    `,
    tests: [
      t('nests prefixed keys and ignores the rest', `${has('envToNested')}
        const env = { APP_PORT: '8080', APP_DB__HOST: 'db.internal', APP_DB__POOL_SIZE: '10', APP_CACHE__REDIS__URL: 'redis://c', HOME: '/root', APP_: 'x' };
        assert.deepStrictEqual(mod.envToNested(env, 'APP_'), { port: '8080', db: { host: 'db.internal', poolSize: '10' }, cache: { redis: { url: 'redis://c' } } });
        assert.deepStrictEqual(mod.envToNested({ PATH: '/bin' }, 'APP_'), {});`),
      t('reports a value/parent conflict', `${has('envToNested')}
        assert.throws(() => mod.envToNested({ APP_DB__HOST: 'h', APP_DB: 'sqlite' }, 'APP_'), (e) => e.message.includes('conflict') && e.message.includes('APP_DB'));
        assert.throws(() => mod.envToNested({ SVC_A__B: '1', SVC_A__B__C: '2' }, 'SVC_'), (e) => e.message.includes('conflict') && e.message.includes('SVC_A__B'));`),
      t('works with other prefixes', `${has('envToNested')}
        assert.deepStrictEqual(mod.envToNested({ SHOP_MAIL__FROM_ADDRESS: 'a@b.c', APP_PORT: '1' }, 'SHOP_'), { mail: { fromAddress: 'a@b.c' } });`),
    ],
    hints: ['Walk the path, creating `{}` for missing parents.', 'Before descending into a parent, check it is not already a string. Before setting a leaf, check it is not already an object.'],
    explanation: 'Sorting keeps the output and any conflict message identical on every machine, which matters when a deploy fails and someone compares two hosts. A loud conflict error beats silently letting one variable overwrite the other depending on key order.',
    skills: ['deployment'],
  }),
  codeEx({
    slug: 'coerce-like',
    title: 'Coerce a string using the default type',
    prompt:
      'Export `coerceLike(raw, fallback, key)`. `raw` is a string from the environment and `fallback` is the default value for that setting. Return `raw` converted to the default\'s type:\n\n' +
      '- **number**: `Number(raw)`. Throw a `TypeError` if `raw` is blank or the result is not finite.\n' +
      '- **boolean**: `true` for `true/1/yes/on`, `false` for `false/0/no/off` (case-insensitive, trimmed). Anything else throws a `TypeError`.\n' +
      '- **array**: split on commas, trim each item, drop empty items.\n' +
      '- **string**: return `raw` unchanged.\n' +
      '- anything else (objects, `null`): throw a `TypeError`.\n\n' +
      'Every error message must contain `key` so the operator knows which variable is wrong.',
    starter: S('coerceLike(raw, fallback, key)'),
    solution: COERCE.replace('function coerceLike', 'export function coerceLike'),
    tests: [
      t('numbers', `${has('coerceLike')}
        assert.equal(mod.coerceLike('8080', 3000, 'port'), 8080);
        assert.equal(mod.coerceLike(' 0.5 ', 1, 'ratio'), 0.5);
        assert.throws(() => mod.coerceLike('eighty', 3000, 'port'), (e) => e instanceof TypeError && e.message.includes('port'));
        assert.throws(() => mod.coerceLike('', 3000, 'port'), TypeError);
        assert.throws(() => mod.coerceLike('Infinity', 3000, 'port'), TypeError);`),
      t('booleans', `${has('coerceLike')}
        for (const v of ['true', 'TRUE', '1', 'yes', ' on ']) assert.equal(mod.coerceLike(v, false, 'debug'), true, v);
        for (const v of ['false', 'False', '0', 'no', 'off']) assert.equal(mod.coerceLike(v, true, 'debug'), false, v);
        assert.throws(() => mod.coerceLike('maybe', false, 'features.search'), (e) => e instanceof TypeError && e.message.includes('features.search'));`),
      t('arrays, strings, and objects', `${has('coerceLike')}
        assert.deepStrictEqual(mod.coerceLike('https://a.com, https://b.com,,', [], 'origins'), ['https://a.com', 'https://b.com']);
        assert.deepStrictEqual(mod.coerceLike('', ['x'], 'origins'), []);
        assert.equal(mod.coerceLike(' keep spaces ', 'dflt', 'name'), ' keep spaces ');
        assert.throws(() => mod.coerceLike('x', { host: 'h' }, 'db'), (e) => e instanceof TypeError && e.message.includes('db'));`),
    ],
    hints: ['Branch on `typeof fallback`, and check `Array.isArray` before treating it as an object.', 'Blank strings convert to `0` with `Number`, so reject them first.'],
    explanation: 'The default value doubles as a type declaration, so the loader needs no separate schema. Failing loudly with the key name turns a typo in a deploy setting into a clear startup error instead of a strange runtime bug hours later.',
    skills: ['deployment', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-deep-merge',
    title: 'Deep merge two config layers',
    prompt: 'Arrange the lines into `deepMerge(base, override)`. Nested plain objects merge key by key; any other value in `override` replaces the base value. `base` must not be mutated. (`isPlain` is already defined.)',
    lines: [
      'function deepMerge(base, override) {',
      '  const out = { ...base };',
      '  for (const [key, value] of Object.entries(override)) {',
      '    const both = isPlain(out[key]) && isPlain(value);',
      '    out[key] = both ? deepMerge(out[key], value) : value;',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ['  const out = base;'],
    hints: ['The function must not change `base`.', 'Recursion happens only when both sides are plain objects.'],
    explanation: 'Spreading `base` into a new object protects the caller, and recursing only when both sides are objects lets a layer replace a scalar or an array wholesale. Assigning `out = base` (the distractor) would quietly edit the defaults shared by every later load.',
    skills: ['deployment', 'immutability'],
  }),
  codeEx({
    slug: 'layer-config',
    title: 'Layer config and track sources',
    prompt:
      'Export `layerConfig(layers)` where `layers` is an array of `{ name, values }`, lowest priority first (for example defaults, then a file, then the environment). Return `{ config, sources }`:\n\n' +
      '- `config` is the deep merge of every layer. Plain objects merge key by key; arrays and scalars replace whatever was there.\n' +
      '- `sources` maps each **leaf** path in the final config (dotted, such as `"db.host"`) to the name of the layer that supplied it. Arrays count as leaves.\n' +
      '- Do not mutate any layer, and do not share arrays with the input.',
    starter: S('layerConfig(layers)'),
    solution: code`
      const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

      function apply(target, src, layer, prefix, setBy) {
        for (const [k, v] of Object.entries(src)) {
          const path = prefix ? prefix + '.' + k : k;
          if (isPlain(v)) {
            if (!isPlain(target[k])) target[k] = {};
            apply(target[k], v, layer, path, setBy);
          } else {
            target[k] = Array.isArray(v) ? [...v] : v;
            setBy[path] = layer;
          }
        }
      }

      function leaves(obj, prefix, out) {
        for (const [k, v] of Object.entries(obj)) {
          const path = prefix ? prefix + '.' + k : k;
          if (isPlain(v)) leaves(v, path, out);
          else out.push(path);
        }
        return out;
      }

      export function layerConfig(layers) {
        const config = {};
        const setBy = {};
        for (const { name, values } of layers) apply(config, values, name, '', setBy);
        const sources = {};
        for (const path of leaves(config, '', [])) sources[path] = setBy[path];
        return { config, sources };
      }
    `,
    tests: [
      t('merges layers and records who set each value', `${has('layerConfig')}
        const layers = [
          { name: 'defaults', values: { port: 3000, db: { host: 'localhost', poolSize: 5 }, origins: ['http://localhost'] } },
          { name: 'file', values: { db: { poolSize: 10 } } },
          { name: 'env', values: { port: 8080, origins: ['https://shop.example'] } },
        ];
        const before = JSON.stringify(layers);
        const { config, sources } = mod.layerConfig(layers);
        assert.deepStrictEqual(config, { port: 8080, db: { host: 'localhost', poolSize: 10 }, origins: ['https://shop.example'] });
        assert.deepStrictEqual(sources, { port: 'env', 'db.host': 'defaults', 'db.poolSize': 'file', origins: 'env' });
        assert.equal(JSON.stringify(layers), before, 'layers must not be mutated');
        config.origins.push('x');
        assert.deepStrictEqual(layers[2].values.origins, ['https://shop.example'], 'arrays must be copied');`),
      t('a scalar can replace a whole object', `${has('layerConfig')}
        const { config, sources } = mod.layerConfig([
          { name: 'defaults', values: { cache: { ttl: 60, size: 100 }, name: 'shop' } },
          { name: 'env', values: { cache: false } },
        ]);
        assert.deepStrictEqual(config, { cache: false, name: 'shop' });
        assert.deepStrictEqual(sources, { cache: 'env', name: 'defaults' }, 'no stale cache.ttl entries');`),
      t('no layers gives an empty config', `${has('layerConfig')}
        assert.deepStrictEqual(mod.layerConfig([]), { config: {}, sources: {} });`),
    ],
    hints: ['Merge recursively into a fresh object, recording `path -> layer` whenever you set a leaf.', 'At the end, keep only the source entries for paths that are still leaves in the final config.'],
    explanation: '"Where did this value come from?" is the first question during a misconfigured deploy. Recording provenance as you merge answers it instantly, and filtering to final leaves keeps the report honest when a later layer replaced a whole subtree.',
    skills: ['deployment', 'immutability'],
  }),
  spotEx({
    slug: 'spot-boolean-flag',
    title: 'Debug mode will not turn off',
    prompt: 'Production sets `DEBUG=false`, `WORKERS=8`, and `REGION=eu-west`, yet the service still prints verbose debug logs. Workers and region are correct. Click the line that causes the bug.',
    code: code`
      function loadSettings(env) {
        return {
          debug: Boolean(env.DEBUG),
          workers: Number(env.WORKERS ?? 2),
          region: env.REGION ?? 'us-east',
        };
      }`,
    bugLines: [3],
    hints: ['What is `Boolean("false")`?'],
    explanation: 'Every non-empty string is truthy, so `Boolean("false")` is `true`. Parse booleans from explicit words instead, for example `["true", "1", "yes"].includes(env.DEBUG?.toLowerCase())`.',
    skills: ['debugging', 'deployment'],
  }),
  fnEx({
    slug: 'redact-config',
    title: 'Redact secrets before logging config',
    prompt:
      'Export `redactConfig(config, words)` that returns a deep copy safe to log:\n\n' +
      '- If a key\'s name, lowercased, contains any of `words`, replace its whole value (even an object) with `"[redacted]"`.\n' +
      '- Any string value that embeds credentials in a URL, like `postgres://app:hunter2@db/shop`, keeps the scheme and user but hides the password: `postgres://app:[redacted]@db/shop`.\n' +
      '- Recurse into objects and arrays.',
    fn: 'redactConfig',
    cases: [
      { args: [{ db: { url: 'postgres://app:hunter2@db.internal:5432/shop', poolSize: 5 }, apiToken: 'abc', name: 'shop' }, ['password', 'secret', 'token']],
        expect: { db: { url: 'postgres://app:[redacted]@db.internal:5432/shop', poolSize: 5 }, apiToken: '[redacted]', name: 'shop' } },
      { args: [{ stripe: { secretKey: 'sk_live_1', publishableKey: 'pk_1' }, smtp: { password: 'x', host: 'mail' } }, ['secret', 'password']],
        expect: { stripe: { secretKey: '[redacted]', publishableKey: 'pk_1' }, smtp: { password: '[redacted]', host: 'mail' } } },
      { args: [{ upstreams: ['redis://default:pw@cache:6379', 'http://api.internal'] }, []],
        expect: { upstreams: ['redis://default:[redacted]@cache:6379', 'http://api.internal'] } },
      { args: [{ secrets: { a: 1 }, dbPassword: 1234, port: 80 }, ['secret', 'password']], expect: { secrets: '[redacted]', dbPassword: '[redacted]', port: 80 } },
    ],
    starter: S('redactConfig(config, words)'),
    solution: code`
      const URL_CREDS = /^([a-z][a-z0-9+.-]*:\\/\\/[^:\\/@]+:)[^@]+@/i;

      function clean(value, words) {
        if (Array.isArray(value)) return value.map((v) => clean(v, words));
        if (value !== null && typeof value === 'object') {
          const out = {};
          for (const [k, v] of Object.entries(value)) {
            const lower = k.toLowerCase();
            out[k] = words.some((w) => lower.includes(w)) ? '[redacted]' : clean(v, words);
          }
          return out;
        }
        if (typeof value === 'string') return value.replace(URL_CREDS, '$1[redacted]@');
        return value;
      }

      export function redactConfig(config, words) {
        return clean(config, words);
      }
    `,
    hints: ['Recurse with one helper that handles arrays, objects, strings, and everything else.', 'A regex with a capture group for `scheme://user:` lets you replace only the password part.'],
    explanation: 'Startup logs that print the effective config are very useful, and very dangerous if they leak credentials into a log system many people can read. Redacting by key name catches obvious secrets, and the URL rule catches passwords hidden inside connection strings, the most common leak.',
    skills: ['deployment', 'observability'],
  }),
  fillEx({
    slug: 'fill-twelve-factor',
    title: 'The config rule in one paragraph',
    mode: 'text',
    prompt: 'Fill in the blanks to complete the twelve-factor rule for config.',
    template: 'Config is everything that is likely to ___ between deploys. A twelve-factor app reads it from ___ variables, never from constants in the code. The same ___ is then promoted to every environment, and only the config changes.',
    blanks: [['vary', 'change', 'differ'], ['environment', 'env'], ['build', 'artifact', 'image']],
    hints: ['Think about what is different between staging and production.'],
    explanation: 'Keeping config out of the code is what makes "build once, deploy many" possible: one artifact, many environments, each with its own variables.',
  }),
  codeEx({
    slug: 'resolve-config',
    title: 'Challenge: a complete config resolver',
    difficulty: 3,
    prompt:
      'Export `resolveConfig({ defaults, env, prefix, overrides = {}, required = [] })` that combines the pieces of this lesson. Return `{ config, sources, unknown }`.\n\n' +
      '1. Start from a deep copy of `defaults`. Every leaf path gets source `"default"`.\n' +
      '2. For each env key with the prefix (sorted), compute its path (`APP_DB__POOL_SIZE` gives `db.poolSize`). If `defaults` has no value at that path, add the **key** to `unknown` and skip it. Otherwise coerce the string like the default (the `coerceLike` rules) and set it with source `"env"`.\n' +
      '3. Apply `overrides` (already typed, nested) leaf by leaf with source `"override"`. Arrays are leaves.\n' +
      '4. Every dotted path in `required` must end up not `undefined`, `null`, or `""`; otherwise record `"<path> is required"`.\n\n' +
      'Collect **all** problems (coercion errors from step 2 and missing required values) and throw one `Error` whose message joins them with `"; "`. Coercion messages must mention the dotted path. Never mutate `defaults`.',
    starter: S('resolveConfig({ defaults, env, prefix, overrides = {}, required = [] })'),
    solution: TO_PATH + '\n\n' + COERCE + '\n\n' + code`
      const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
      const get = (obj, path) => path.reduce((node, p) => (node == null ? undefined : node[p]), obj);
      function set(obj, path, value) {
        let node = obj;
        for (const p of path.slice(0, -1)) {
          if (!isPlain(node[p])) node[p] = {};
          node = node[p];
        }
        node[path[path.length - 1]] = value;
      }
      function leaves(obj, prefix, out) {
        for (const [k, v] of Object.entries(obj)) {
          const path = [...prefix, k];
          if (isPlain(v)) leaves(v, path, out);
          else out.push([path, v]);
        }
        return out;
      }

      export function resolveConfig({ defaults, env, prefix, overrides = {}, required = [] }) {
        const config = structuredClone(defaults);
        const sources = {};
        const unknown = [];
        const errors = [];
        for (const [path] of leaves(defaults, [], [])) sources[path.join('.')] = 'default';
        for (const key of Object.keys(env).sort()) {
          if (!key.startsWith(prefix) || key.length === prefix.length) continue;
          const path = toPath(key, prefix);
          const fallback = get(defaults, path);
          if (fallback === undefined) {
            unknown.push(key);
            continue;
          }
          try {
            set(config, path, coerceLike(env[key], fallback, path.join('.')));
            sources[path.join('.')] = 'env';
          } catch (err) {
            errors.push(err.message);
          }
        }
        for (const [path, value] of leaves(overrides, [], [])) {
          set(config, path, Array.isArray(value) ? [...value] : value);
          sources[path.join('.')] = 'override';
        }
        for (const p of required) {
          const v = get(config, p.split('.'));
          if (v === undefined || v === null || v === '') errors.push(p + ' is required');
        }
        if (errors.length) throw new Error(errors.join('; '));
        return { config, sources, unknown };
      }
    `,
    tests: [
      t('resolves defaults, env, and overrides', `${has('resolveConfig')}
        const defaults = { port: 3000, db: { host: 'localhost', poolSize: 5, password: '' }, features: { search: false }, allowedOrigins: [] };
        const env = { APP_PORT: '8080', APP_DB__POOL_SIZE: '20', APP_FEATURES__SEARCH: 'true', APP_ALLOWED_ORIGINS: 'https://a.com, https://b.com', APP_DB__PASSWORD: 'pw', PATH: '/bin', APP_COLOUR: 'blue' };
        const before = JSON.stringify(defaults);
        const out = mod.resolveConfig({ defaults, env, prefix: 'APP_', overrides: { db: { host: 'db.test' } }, required: ['db.password'] });
        assert.deepStrictEqual(out.config, { port: 8080, db: { host: 'db.test', poolSize: 20, password: 'pw' }, features: { search: true }, allowedOrigins: ['https://a.com', 'https://b.com'] });
        assert.deepStrictEqual(out.sources, { port: 'env', 'db.host': 'override', 'db.poolSize': 'env', 'db.password': 'env', 'features.search': 'env', allowedOrigins: 'env' });
        assert.deepStrictEqual(out.unknown, ['APP_COLOUR']);
        assert.equal(JSON.stringify(defaults), before, 'defaults must not be mutated');`),
      t('reports every problem at once', `${has('resolveConfig')}
        const defaults = { port: 3000, db: { password: '' }, features: { search: false } };
        const env = { APP_PORT: 'eighty', APP_FEATURES__SEARCH: 'maybe' };
        assert.throws(() => mod.resolveConfig({ defaults, env, prefix: 'APP_', required: ['db.password'] }), (e) =>
          e.message.includes('port') && e.message.includes('features.search') && e.message.includes('db.password is required') && e.message.split('; ').length === 3);`),
      t('a variable cannot replace a whole section', `${has('resolveConfig')}
        assert.throws(() => mod.resolveConfig({ defaults: { db: { host: 'h' } }, env: { APP_DB: 'x' }, prefix: 'APP_' }), (e) => e.message.includes('db'));
        const ok = mod.resolveConfig({ defaults: { name: 'svc' }, env: {}, prefix: 'APP_' });
        assert.deepStrictEqual(ok, { config: { name: 'svc' }, sources: { name: 'default' }, unknown: [] });`),
    ],
    hints: ['Reuse your path conversion and coercion logic as private helpers.', 'Push errors into an array instead of throwing immediately; throw once at the end.', 'Look the default up with the same path you will set.'],
    explanation: 'A resolver that reports every problem in one message saves a deploy-fix-redeploy cycle per typo. Unknown keys catch misspelled variables, provenance explains surprises, and using defaults as the type schema keeps everything in one place.',
    skills: ['deployment', 'crud-validation'],
  }),
  fnEx({
    slug: 'explain-config',
    title: 'Explain the effective config',
    reviewOf: ref(M, 'twelve-factor-config', 'resolve-config'),
    prompt:
      'Operators need a readable report of what a service is running with. Export `explainConfig(config, sources, secretWords)` that returns one line per **leaf** of `config` (arrays are leaves), sorted by dotted path:\n\n' +
      '`<path> = <JSON value> (<source>)`\n\n' +
      'If any segment of the path, lowercased, contains one of `secretWords`, print `[redacted]` instead of the value. Use `unknown` when `sources` has no entry for a path.',
    fn: 'explainConfig',
    cases: [
      { args: [{ port: 8080, db: { host: 'db', password: 'pw' }, origins: ['a', 'b'] }, { port: 'env', 'db.host': 'default', 'db.password': 'env', origins: 'override' }, ['password']],
        expect: ['db.host = "db" (default)', 'db.password = [redacted] (env)', 'origins = ["a","b"] (override)', 'port = 8080 (env)'] },
      { args: [{ secrets: { stripe: 'sk' }, debug: false }, { debug: 'env' }, ['secret']],
        expect: ['debug = false (env)', 'secrets.stripe = [redacted] (unknown)'] },
      { args: [{}, {}, []], expect: [] },
    ],
    starter: S('explainConfig(config, sources, secretWords)'),
    solution: code`
      const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

      export function explainConfig(config, sources, secretWords) {
        const lines = [];
        const walk = (obj, prefix) => {
          for (const [k, v] of Object.entries(obj)) {
            const path = [...prefix, k];
            if (isPlain(v)) { walk(v, path); continue; }
            const secret = path.some((seg) => secretWords.some((w) => seg.toLowerCase().includes(w)));
            const dotted = path.join('.');
            lines.push([dotted, dotted + ' = ' + (secret ? '[redacted]' : JSON.stringify(v)) + ' (' + (sources[dotted] ?? 'unknown') + ')']);
          }
        };
        walk(config, []);
        return lines.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map((l) => l[1]);
      }
    `,
    hints: ['Walk the config recursively, collecting `[path, line]` pairs.', 'Sort by path with a plain string comparison, not `localeCompare`, so the order is the same everywhere.'],
    explanation: 'This is the read side of provenance: a report you can paste into an incident channel without leaking secrets. Checking every path segment means a whole `secrets` section is hidden, not just keys literally named "password".',
    skills: ['deployment', 'observability'],
  }),
]);

// ---------- Lesson 2: build once, promote everywhere ----------

const artifacts = lesson('artifacts-promotion', 'Build once, promote everywhere', `
## Build, release, run

Twelve-factor apps separate three stages:

- **Build** turns a commit into an **artifact**: a bundle, a tarball, or a container image. It runs once per commit.
- **Release** combines one artifact with one environment's config. Releases are numbered and never edited; a change means a new release.
- **Run** starts processes from a release.

The key rule is **build once, promote everywhere**. The exact artifact that passed tests in staging is the one that goes to production. If you rebuild for production, you ship bytes nobody tested: a dependency may have published a new patch version overnight, or the build machine may differ.

To promote "the same artifact", you need a reliable identity for it. Names and tags (\`v1.4.2\`, \`latest\`) can be moved to point at something else. A **digest**, a cryptographic hash of the content, cannot: change one byte and the digest changes. Deploy tools record digests, and promotion compares them.

### Worked example: a content digest

\`\`\`js
import { createHash } from 'node:crypto';
const sha = (s) => createHash('sha256').update(s).digest('hex');

function artifactDigest(files) {
  const lines = Object.keys(files).sort().map((p) => p + '\\0' + sha(files[p]));
  return 'sha256:' + sha(lines.join('\\n'));
}
\`\`\`

The paths are **sorted**, so two builds that wrote files in a different order get the same digest. Each line pairs a path with the hash of its content, separated by a NUL character that cannot appear in a path. That way renaming a file or moving content between files both change the result. Hashing the joined lines gives one short identity for the whole artifact.

### Environments

A typical path is dev, then staging, then production. Each step is a **promotion**: deploy the digest that is already healthy in the previous environment. Production usually also needs an approval.

### Common mistakes

- **Rebuilding per environment**, so prod runs untested bytes.
- **Baking config into the artifact**, such as inlining a staging API URL into a frontend bundle at build time. Then the artifact only works in one place.
- **Deploying by mutable tag** (\`:latest\`). Two deploys of "the same" tag can pull different images.
- **Non-reproducible builds** that embed timestamps or random ids, so every build of the same commit gets a new digest.
`, [
  quiz({
    slug: 'quiz-rebuild-for-prod',
    prompt: 'A team runs `npm install && npm run build` separately for staging and for production from the same commit. What is the main risk?',
    options: [
      'Production can receive bytes that were never tested in staging',
      'The production build will be slower than the staging build, delaying the release',
      'Environment variables will not be available in production',
      'Staging will run out of disk space',
    ],
    answer: 0,
    hints: ['What can change between two installs of the same package.json?'],
    explanation: 'Two builds of one commit can differ: a dependency publishes a patch, a build tool updates, or the machine differs. Building once and promoting the same digest guarantees that what you tested is what you ship.',
  }),
  flashcard({
    slug: 'card-build-release-run',
    front: 'What are the build, release, and run stages?',
    back: '**Build** turns a commit into an artifact. **Release** combines that artifact with one environment\'s config and gets a number. **Run** starts processes from a release.',
    explanation: 'Keeping the stages separate means config changes create new releases without rebuilding, and rollbacks redeploy an earlier release.',
  }),
  outputEx({
    slug: 'output-digest-order',
    prompt: 'This toy digest hashes `path=content` pairs. Predict the output.',
    code: code`
      function hash(text) {
        let h = 7;
        for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 1000003;
        return h;
      }
      function digest(files, sorted) {
        const paths = Object.keys(files);
        if (sorted) paths.sort();
        return hash(paths.map((p) => p + '=' + files[p]).join(';'));
      }
      const a = { 'app.js': 'v2', 'lib.js': 'util' };
      const b = { 'lib.js': 'util', 'app.js': 'v2' };
      console.log('unsorted equal:', digest(a, false) === digest(b, false));
      console.log('sorted equal:', digest(a, true) === digest(b, true));
    `,
    hints: ['`Object.keys` returns keys in insertion order for string keys.'],
    explanation: 'Without sorting, the two objects list their files in different orders, so the hashed text differs even though the content is identical. Sorting the paths first makes the digest depend only on content, which is what an artifact identity needs.',
  }),
  stepsEx({
    slug: 'worked-artifact-digest',
    title: 'Designing an artifact digest',
    prompt: 'Build up a digest function and see why each detail is there.',
    steps: [
      { text: 'First attempt: `sha(Object.values(files).join(""))`. It hashes all content glued together.',
        question: 'Which change would this first attempt fail to detect?', options: ['Renaming server.js to app.js', 'Editing a line in server.js', 'Adding a new file with content'], answer: 0 },
      { text: 'Renaming a file leaves the content the same, so the digest does not change. Fix: include paths, as `path + "=" + content` lines.',
        question: 'Two builds write the same files in a different order. Are the digests equal yet?', options: ['No, the line order differs', 'Yes, always'], answer: 0 },
      { text: 'Object key order follows insertion order, so the lines can come out in a different order. Fix: sort the paths before building lines.',
        question: 'Why hash each file\'s content separately instead of embedding raw content in the line?', options: ['So content containing the separator cannot fake a different file layout', 'Because sha256 cannot hash long strings', 'To make the digest shorter than 64 characters, so it fits in a tag'], answer: 0 },
      { text: 'If raw content can contain `=` or newlines, different layouts can produce the same text. Hashing each file gives fixed-length hex, and a NUL separator cannot appear in a path. Final form: sort paths, map each to `path + "\\0" + sha(content)`, join with newlines, hash, and prefix `sha256:`.' },
    ],
    hints: ['For each version, ask which change it cannot see.'],
    explanation: 'A good digest changes when anything meaningful changes (content, names, layout) and stays the same when nothing does (write order). Every detail in the final function closes one of those gaps.',
  }),
  fnEx({
    slug: 'artifact-version',
    title: 'Version strings for builds',
    prompt:
      'Export `artifactVersion({ version, sha, buildNumber, branch })`. Use the first 7 characters of `sha`, lowercased.\n\n' +
      '- On `main` or `master`: `"<version>+build.<buildNumber>.<sha7>"`.\n' +
      '- On any other branch: `"<version>-<slug>.<buildNumber>+<sha7>"`, where `slug` is the branch lowercased, every run of non-alphanumeric characters replaced with `-`, leading/trailing dashes removed, cut to 20 characters, and any trailing dash removed again.',
    fn: 'artifactVersion',
    cases: [
      { args: [{ version: '1.4.2', sha: 'ABC1234def5678', buildNumber: 57, branch: 'main' }], expect: '1.4.2+build.57.abc1234' },
      { args: [{ version: '1.4.2', sha: 'abc1234def5678', buildNumber: 58, branch: 'feature/Login-Page' }], expect: '1.4.2-feature-login-page.58+abc1234' },
      { args: [{ version: '2.0.0', sha: '0123456789', buildNumber: 3, branch: 'fix/very-long-branch-name-for-testing' }], expect: '2.0.0-fix-very-long-branch.3+0123456' },
      { args: [{ version: '2.0.0', sha: 'ffffffff', buildNumber: 9, branch: 'release/2024__hotfix--x' }], expect: '2.0.0-release-2024-hotfix.9+fffffff' },
      { args: [{ version: '0.1.0', sha: 'aaaaaaab', buildNumber: 1, branch: 'master' }], expect: '0.1.0+build.1.aaaaaaa' },
    ],
    starter: S('artifactVersion({ version, sha, buildNumber, branch })'),
    solution: code`
      export function artifactVersion({ version, sha, buildNumber, branch }) {
        const short = sha.slice(0, 7).toLowerCase();
        if (branch === 'main' || branch === 'master') return version + '+build.' + buildNumber + '.' + short;
        const slug = branch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20).replace(/-+$/, '');
        return version + '-' + slug + '.' + buildNumber + '+' + short;
      }
    `,
    hints: ['`/[^a-z0-9]+/g` matches each run of unwanted characters.', 'Cutting to 20 characters can leave a dash at the end, so strip again after slicing.'],
    explanation: 'Semver puts pre-release labels after `-` and build metadata after `+`. Branch builds become pre-releases, which sort below the real version, while main builds carry only metadata. The commit sha in every version lets anyone trace a running artifact back to its source.',
  }),
  codeEx({
    slug: 'artifact-digest',
    title: 'Content digest for an artifact',
    prompt:
      'Export `artifactDigest(files)`, where `files` maps paths to string contents. Use `createHash` from `node:crypto` with sha256 and hex output:\n\n' +
      '1. Sort the paths.\n' +
      '2. Map each path to `path + "\\0" + sha256(content)` (a NUL character as separator).\n' +
      '3. Join those lines with `"\\n"`, hash the result, and return `"sha256:" + hex`.',
    starter: S('artifactDigest(files)', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      const sha = (s) => createHash('sha256').update(s).digest('hex');

      export function artifactDigest(files) {
        const lines = Object.keys(files).sort().map((p) => p + '\\0' + sha(files[p]));
        return 'sha256:' + sha(lines.join('\\n'));
      }
    `,
    tests: [
      t('matches the specified algorithm', `${has('artifactDigest')}
        const { createHash } = await import('node:crypto');
        const sha = (s) => createHash('sha256').update(s).digest('hex');
        const files = { 'server.js': 'listen()', 'package.json': '{}' };
        const expected = 'sha256:' + sha(['package.json\\0' + sha('{}'), 'server.js\\0' + sha('listen()')].join('\\n'));
        assert.equal(mod.artifactDigest(files), expected);
        assert.match(mod.artifactDigest({}), /^sha256:[0-9a-f]{64}$/);`),
      t('ignores write order but sees every real change', `${has('artifactDigest')}
        const d = mod.artifactDigest;
        assert.equal(d({ a: '1', b: '2' }), d({ b: '2', a: '1' }), 'order must not matter');
        assert.notEqual(d({ a: '1', b: '2' }), d({ a: '1', b: '3' }), 'content change');
        assert.notEqual(d({ a: '1' }), d({ c: '1' }), 'rename');
        assert.notEqual(d({ a: 'x', b: 'y' }), d({ a: 'y', b: 'x' }), 'content moved between files');
        assert.notEqual(d({ a: 'bc' }), d({ ab: 'c' }), 'path/content boundary');`),
      t("key order does not matter; contents and paths do", "const a = mod.artifactDigest({ 'b.txt': 'x', 'a.txt': 'y' }); assert.match(a, /^sha256:[0-9a-f]{64}$/); assert.equal(mod.artifactDigest({ 'a.txt': 'y', 'b.txt': 'x' }), a, 'the order of the keys must not change the digest'); assert.notEqual(mod.artifactDigest({ 'a.txt': 'x', 'b.txt': 'y' }), a, 'swapping contents must change the digest'); assert.notEqual(mod.artifactDigest({ 'a.txt': 'y', 'c.txt': 'x' }), a, 'renaming a file must change the digest');"),
    ],
    hints: ['`Object.keys(files).sort()` gives a stable order.', 'Write a small `sha(s)` helper and use it twice: per file, then for the whole list.'],
    explanation: 'This is the same idea registries use for image digests: identity comes from content, not names. Deploy tools that pin digests can promote with confidence, because a digest that matches staging means byte-for-byte the same artifact.',
    skills: ['deployment'],
  }),
  fnEx({
    slug: 'find-baked-config',
    title: 'Detect config baked into a build',
    difficulty: 1,
    prompt:
      'A frontend bundle should not contain environment-specific values; otherwise it only works in one environment. Export `findBakedConfig(bundle, envValues)` that returns the **names** of variables in `envValues` whose value is at least 4 characters long and appears literally in the `bundle` text, sorted alphabetically.',
    fn: 'findBakedConfig',
    cases: [
      { args: ['const API="https://staging-api.shop.dev";fetch(API+"/cart")', { API_URL: 'https://staging-api.shop.dev', REGION: 'eu', SENTRY_ENV: 'staging' }], expect: ['API_URL', 'SENTRY_ENV'] },
      { args: ['const API=window.__CONFIG__.apiUrl', { API_URL: 'https://api.shop.dev' }], expect: [] },
      { args: ['k="pk_test_123";h="cdn.shop.dev"', { STRIPE_KEY: 'pk_test_123', CDN_HOST: 'cdn.shop.dev', A: '' }], expect: ['CDN_HOST', 'STRIPE_KEY'] },
    ],
    starter: S('findBakedConfig(bundle, envValues)'),
    solution: code`
      export function findBakedConfig(bundle, envValues) {
        return Object.entries(envValues)
          .filter(([, value]) => value.length >= 4 && bundle.includes(value))
          .map(([name]) => name)
          .sort();
      }
    `,
    hints: ['`String.prototype.includes` does the literal search.', 'Very short values like `"eu"` would match by accident, hence the length rule.'],
    explanation: 'Bundlers often inline variables at build time, which silently ties an artifact to one environment. The fix is to read such values at runtime (for example from a small config endpoint or an injected `window.__CONFIG__`) so one bundle can be promoted everywhere.',
  }),
  fnEx({
    slug: 'config-drift',
    title: 'Config drift between environments',
    prompt:
      'Staging should mirror production except for values that must differ. Export `configDrift(a, b, allowed = [])` for two flat variable maps. Return `{ onlyInA, onlyInB, different }`, each sorted:\n\n' +
      '- `onlyInA` / `onlyInB`: keys present in just one map (always reported).\n' +
      '- `different`: keys in both whose values differ, **except** keys listed in `allowed` (such as `DATABASE_URL`).',
    fn: 'configDrift',
    cases: [
      { args: [{ DATABASE_URL: 'pg://staging', WORKERS: '2', LOG_LEVEL: 'debug', NEW_FLAG: '1' }, { DATABASE_URL: 'pg://prod', WORKERS: '8', LOG_LEVEL: 'debug', LEGACY: 'x' }, ['DATABASE_URL']],
        expect: { onlyInA: ['NEW_FLAG'], onlyInB: ['LEGACY'], different: ['WORKERS'] } },
      { args: [{ A: '1', B: '2' }, { B: '2', A: '1' }], expect: { onlyInA: [], onlyInB: [], different: [] } },
      { args: [{ SECRET: 'x' }, {}, ['SECRET']], expect: { onlyInA: ['SECRET'], onlyInB: [], different: [] } },
      { args: [{ Z: '1', M: '1' }, { Z: '2', M: '3' }], expect: { onlyInA: [], onlyInB: [], different: ['M', 'Z'] } },
    ],
    starter: S('configDrift(a, b, allowed = [])'),
    solution: code`
      export function configDrift(a, b, allowed = []) {
        const onlyInA = Object.keys(a).filter((k) => !(k in b)).sort();
        const onlyInB = Object.keys(b).filter((k) => !(k in a)).sort();
        const different = Object.keys(a).filter((k) => k in b && a[k] !== b[k] && !allowed.includes(k)).sort();
        return { onlyInA, onlyInB, different };
      }
    `,
    hints: ['Use `k in b` to test presence.', 'The allow-list only silences value differences, not missing keys.'],
    explanation: 'Environment parity keeps staging useful: if staging runs with 2 workers and production with 8, a concurrency bug can hide until launch. A key missing from production is always worth reporting, even if its value is expected to differ, because the app may crash on startup without it.',
    skills: ['deployment'],
  }),
  parsonsEx({
    slug: 'parsons-promote',
    title: 'Promote, do not rebuild',
    prompt: 'Arrange the lines into `promote(registry, buildId, from, to)`: refuse unless `buildId` is what currently runs in `from`, then deploy that same build to `to` and return what now runs there.',
    lines: [
      'function promote(registry, buildId, from, to) {',
      '  const current = registry.current(from);',
      '  if (current !== buildId) {',
      "    throw new Error(buildId + ' is not running in ' + from);",
      '  }',
      '  registry.deploy(to, buildId);',
      '  return registry.current(to);',
      '}',
    ],
    distractors: ['  const rebuilt = registry.build(buildId, to);'],
    hints: ['The guard must run before anything is deployed.', 'Promotion never creates a new build.'],
    explanation: 'Promotion means moving an existing, tested build forward. Checking what currently runs in the previous environment prevents promoting a build that was rolled back there. Rebuilding (the distractor) would defeat the purpose.',
  }),
  spotEx({
    slug: 'spot-latest-tag',
    title: 'Same release, different code',
    prompt: 'Staging and production both deployed "release 41" an hour apart, but production is running code from a later commit. The release record stores `service`, `repo`, `digest`, and `replicas`. Click the line that causes the bug.',
    code: code`
      function deployManifest(release) {
        return {
          service: release.service,
          image: release.repo + ':latest',
          replicas: release.replicas,
          labels: { release: String(release.number) },
        };
      }`,
    bugLines: [4],
    hints: ['Which field can point somewhere new between the two deploys?'],
    explanation: '`:latest` is a mutable tag. A newer build pushed in that hour moved it, so production pulled different bytes. Use the immutable digest instead: `release.repo + "@" + release.digest`.',
    skills: ['debugging', 'deployment'],
  }),
  fnEx({
    slug: 'promotion-check',
    title: 'Is this promotion allowed?',
    prompt:
      'Export `promotionCheck(digest, target, state)`. Environments go `dev`, `staging`, `prod`. `state` has an entry per environment (`{ digest, healthy }` or `null`) plus `approvals` (a number). Check in this order and return the first failure as `{ ok: false, reason }`, or `{ ok: true }`:\n\n' +
      '1. Unknown target: reason `"unknown environment"`.\n' +
      '2. `state[target]` already runs this digest: `"already deployed"`.\n' +
      '3. Target `dev` is always allowed.\n' +
      '4. The previous environment does not run this digest: `"not running in <prev>"`.\n' +
      '5. It runs there but is not healthy: `"<prev> is unhealthy"`.\n' +
      '6. Target `prod` with fewer than 1 approval: `"prod needs an approval"`.',
    fn: 'promotionCheck',
    cases: [
      { args: ['sha256:aa', 'staging', { dev: { digest: 'sha256:aa', healthy: true }, staging: null, prod: null, approvals: 0 }], expect: { ok: true } },
      { args: ['sha256:aa', 'prod', { dev: { digest: 'sha256:aa', healthy: true }, staging: { digest: 'sha256:aa', healthy: true }, prod: null, approvals: 0 }], expect: { ok: false, reason: 'prod needs an approval' } },
      { args: ['sha256:bb', 'prod', { dev: { digest: 'sha256:bb', healthy: true }, staging: { digest: 'sha256:aa', healthy: true }, prod: null, approvals: 2 }], expect: { ok: false, reason: 'not running in staging' } },
      { args: ['sha256:aa', 'staging', { dev: { digest: 'sha256:aa', healthy: false }, staging: null, prod: null, approvals: 0 }], expect: { ok: false, reason: 'dev is unhealthy' } },
      { args: ['sha256:aa', 'dev', { dev: { digest: 'sha256:aa', healthy: true }, staging: null, prod: null, approvals: 0 }], expect: { ok: false, reason: 'already deployed' } },
      { args: ['sha256:cc', 'dev', { dev: { digest: 'sha256:aa', healthy: false }, staging: null, prod: null, approvals: 0 }], expect: { ok: true } },
      { args: ['sha256:aa', 'qa', { dev: null, staging: null, prod: null, approvals: 0 }], expect: { ok: false, reason: 'unknown environment' } },
    ],
    starter: S('promotionCheck(digest, target, state)'),
    solution: code`
      const ORDER = ['dev', 'staging', 'prod'];

      export function promotionCheck(digest, target, state) {
        const i = ORDER.indexOf(target);
        if (i < 0) return { ok: false, reason: 'unknown environment' };
        if (state[target]?.digest === digest) return { ok: false, reason: 'already deployed' };
        if (i === 0) return { ok: true };
        const prev = ORDER[i - 1];
        if (state[prev]?.digest !== digest) return { ok: false, reason: 'not running in ' + prev };
        if (!state[prev].healthy) return { ok: false, reason: prev + ' is unhealthy' };
        if (target === 'prod' && (state.approvals ?? 0) < 1) return { ok: false, reason: 'prod needs an approval' };
        return { ok: true };
      }
    `,
    hints: ['Find the target\'s index in the environment list; the previous environment is one before it.', 'Optional chaining handles environments that are still `null`.'],
    explanation: 'Promotion gates encode the rule "only move forward what is healthy one step back". Ordering the checks matters: an operator wants to hear "already deployed" before a confusing message about approvals.',
  }),
  matchEx({
    slug: 'match-artifact-terms',
    prompt: 'Match each term with what it means for a deploy.',
    pairs: [
      ['Digest (`sha256:...`)', 'Names the exact bytes; changes whenever content changes'],
      ['Tag (`:v1.4.2`, `:latest`)', 'A human-friendly name that can be moved to another image'],
      ['Build metadata (`+build.57`)', 'Records which CI run produced the artifact'],
      ['Release', 'One artifact combined with one environment\'s config'],
      ['Promotion', 'Deploying the already-tested artifact to the next environment'],
    ],
    hints: ['Which identifier can never be repointed?'],
    explanation: 'Tags are for people and digests are for machines. A release adds config, and promotion moves the same digest forward, which is what makes staging results meaningful for production.',
  }),
  codeEx({
    slug: 'release-registry',
    title: 'Challenge: a release registry with rollback',
    difficulty: 3,
    prompt:
      'Export `createReleaseRegistry({ envs })` where `envs` is the promotion order, such as `["dev", "staging", "prod"]`. Return an object with:\n\n' +
      '- `register(build)`: store `{ id, digest, ... }`. Registering an existing id throws (builds are immutable).\n' +
      '- `deploy(env, buildId)`: throws for an unknown env or build. For any env after the first, the build must have been deployed to the **previous** env at some point; otherwise throw an error mentioning that env. Append to the env\'s history and return the release number (1 for the first deploy to that env, then 2, ...).\n' +
      '- `current(env)`: the build id running now, or `null`.\n' +
      '- `rollback(env)`: redeploy the most recent earlier build in that env\'s history that differs from the current one, append it to history, and return its id. Throw if there is none.\n' +
      '- `history(env)`: a copy of the list of deployed build ids, oldest first.',
    starter: S('createReleaseRegistry({ envs })'),
    solution: code`
      export function createReleaseRegistry({ envs }) {
        const builds = new Map();
        const hist = Object.fromEntries(envs.map((e) => [e, []]));
        const known = (env) => {
          if (!envs.includes(env)) throw new Error('unknown environment ' + env);
          return hist[env];
        };
        return {
          register(build) {
            if (builds.has(build.id)) throw new Error('build ' + build.id + ' already registered');
            builds.set(build.id, { ...build });
          },
          deploy(env, buildId) {
            const h = known(env);
            if (!builds.has(buildId)) throw new Error('unknown build ' + buildId);
            const i = envs.indexOf(env);
            if (i > 0 && !hist[envs[i - 1]].includes(buildId)) throw new Error(buildId + ' was never deployed to ' + envs[i - 1]);
            h.push(buildId);
            return h.length;
          },
          current(env) {
            const h = known(env);
            return h.length ? h[h.length - 1] : null;
          },
          rollback(env) {
            const h = known(env);
            const cur = h[h.length - 1];
            for (let j = h.length - 2; j >= 0; j--) {
              if (h[j] !== cur) {
                h.push(h[j]);
                return h[j];
              }
            }
            throw new Error('nothing to roll back to in ' + env);
          },
          history(env) {
            return [...known(env)];
          },
        };
      }
    `,
    tests: [
      t('deploys move forward one environment at a time', `${has('createReleaseRegistry')}
        const r = mod.createReleaseRegistry({ envs: ['dev', 'staging', 'prod'] });
        r.register({ id: 'b1', digest: 'sha256:1' }); r.register({ id: 'b2', digest: 'sha256:2' });
        assert.throws(() => r.register({ id: 'b1', digest: 'sha256:x' }));
        assert.equal(r.current('prod'), null);
        assert.throws(() => r.deploy('staging', 'b1'), /dev/, 'must reach dev first');
        assert.equal(r.deploy('dev', 'b1'), 1);
        assert.equal(r.deploy('staging', 'b1'), 1);
        assert.equal(r.deploy('dev', 'b2'), 2);
        assert.throws(() => r.deploy('prod', 'b2'), /staging/);
        assert.equal(r.deploy('prod', 'b1'), 1);
        assert.equal(r.current('dev'), 'b2');
        assert.throws(() => r.deploy('qa', 'b1'));
        assert.throws(() => r.deploy('dev', 'nope'));`),
      t('rollback returns to the previous distinct build', `${has('createReleaseRegistry')}
        const r = mod.createReleaseRegistry({ envs: ['dev', 'prod'] });
        for (const id of ['b1', 'b2', 'b3']) { r.register({ id, digest: id }); r.deploy('dev', id); }
        r.deploy('prod', 'b1'); r.deploy('prod', 'b2'); r.deploy('prod', 'b2'); r.deploy('prod', 'b3');
        assert.equal(r.rollback('prod'), 'b2');
        assert.equal(r.current('prod'), 'b2');
        assert.equal(r.rollback('prod'), 'b3', 'the most recent earlier build that differs from b2');
        const h = r.history('prod');
        assert.deepStrictEqual(h, ['b1', 'b2', 'b2', 'b3', 'b2', 'b3']);
        h.push('junk');
        assert.equal(r.history('prod').length, 6, 'history returns a copy');`),
      t('rollback with nothing earlier throws', `${has('createReleaseRegistry')}
        const r = mod.createReleaseRegistry({ envs: ['dev'] });
        r.register({ id: 'b1', digest: 'd' });
        assert.throws(() => r.rollback('dev'));
        r.deploy('dev', 'b1'); r.deploy('dev', 'b1');
        assert.throws(() => r.rollback('dev'), 'redeploying the same build is not something to roll back to');`),
    ],
    hints: ['Keep a `Map` of builds and one history array per environment.', 'The release number is just the new history length.', 'For rollback, walk the history backwards from the second-to-last entry.'],
    explanation: 'History is append-only, so even a rollback is recorded as a new release; you can always see what ran when. Requiring each build to have passed through the previous environment encodes "build once, promote everywhere" directly in the tool.',
    skills: ['deployment'],
  }),
  fnEx({
    slug: 'what-is-where',
    title: 'What runs where?',
    reviewOf: ref(M, 'artifacts-promotion', 'release-registry'),
    prompt:
      'Export `whatIsWhere(events, envs)`. Each event is `{ env, buildId, at }`; the list may be out of order. For each env in `envs` (in order) return `{ env, buildId, since, pending }`:\n\n' +
      '- `buildId` and `since` come from that env\'s latest event by `at` (for equal `at`, the later one in the list wins), or `null` if never deployed.\n' +
      '- `pending` is the previous env\'s current `buildId` when it differs from this env\'s (something is waiting to be promoted); otherwise `null`. The first env\'s `pending` is always `null`.',
    fn: 'whatIsWhere',
    cases: [
      { args: [[{ env: 'prod', buildId: 'b1', at: 50 }, { env: 'dev', buildId: 'b2', at: 40 }, { env: 'dev', buildId: 'b1', at: 10 }, { env: 'staging', buildId: 'b1', at: 20 }], ['dev', 'staging', 'prod']],
        expect: [{ env: 'dev', buildId: 'b2', since: 40, pending: null }, { env: 'staging', buildId: 'b1', since: 20, pending: 'b2' }, { env: 'prod', buildId: 'b1', since: 50, pending: null }] },
      { args: [[{ env: 'dev', buildId: 'b7', at: 5 }], ['dev', 'prod']],
        expect: [{ env: 'dev', buildId: 'b7', since: 5, pending: null }, { env: 'prod', buildId: null, since: null, pending: 'b7' }] },
      { args: [[{ env: 'dev', buildId: 'b1', at: 5 }, { env: 'dev', buildId: 'b2', at: 5 }], ['dev']],
        expect: [{ env: 'dev', buildId: 'b2', since: 5, pending: null }] },
    ],
    starter: S('whatIsWhere(events, envs)'),
    solution: code`
      export function whatIsWhere(events, envs) {
        const latest = {};
        events.forEach((e) => {
          const cur = latest[e.env];
          if (!cur || e.at >= cur.at) latest[e.env] = e;
        });
        const out = [];
        envs.forEach((env, i) => {
          const buildId = latest[env]?.buildId ?? null;
          const prev = i > 0 ? out[i - 1].buildId : null;
          out.push({ env, buildId, since: latest[env]?.at ?? null, pending: prev !== null && prev !== buildId ? prev : null });
        });
        return out;
      }
    `,
    hints: ['One pass over the events with `>=` lets later ties win.', 'Build the result in env order so you can look at the previous entry.'],
    explanation: 'This is the dashboard view of the registry: what runs in each environment and what is queued behind it. Deriving it from an event log, rather than storing it separately, means it can never disagree with the deploy history.',
  }),
]);

export default module_(M, 'Config & Environments', [twelveFactor, artifacts]);
