import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { processEnvExtras } from './w16-key-ideas.mjs';

// ---------- Lesson: process-and-env ----------

const processEnvLesson = lesson(
  'process-and-env',
  'Process, argv, and env',
  `
## The two inputs every CLI and server starts from

A Node process is born with two bags of input: the **command line** (\`process.argv\`) and the **environment** (\`process.env\`).

\`\`\`js
// $ node serve.mjs --port=8080 build
process.argv
// ['/usr/bin/node', '/app/serve.mjs', '--port=8080', 'build']
\`\`\`

Index 0 is the node binary, index 1 is the script path — the arguments *you* care about start at index 2, which is why every CLI begins with \`process.argv.slice(2)\`. Environment variables are simpler but have one trap: **every value is a string**. \`PORT=3000\` arrives as \`'3000'\`, and \`DEBUG=false\` arrives as the *truthy string* \`'false'\`.

### The testability rule

This lesson's functions take \`argv\` and \`env\` as **parameters** instead of reaching for the globals:

\`\`\`js
export function loadPort(env, fallback) {
  const raw = env.PORT;
  if (raw === undefined || !/^\\d+$/.test(raw)) return fallback;
  return Number(raw);
}
// in the app:   loadPort(process.env, 3000)
// in a test:    loadPort({ PORT: '8080' }, 3000)  → 8080
\`\`\`

Line by line: the env object is just data, so the test passes a literal; the digit-regex check rejects \`'abc'\` and \`''\` before \`Number\` can produce \`NaN\`; the fallback makes the function total. One tiny seam — pass the global in at the edge — and everything else is pure and testable.

### Common mistakes

- Reading \`argv[0]\` or \`argv[1]\` as user arguments.
- \`if (env.DEBUG)\` — true for the string \`'false'\`. Parse env booleans explicitly.
- Scattering \`process.env.X\` reads through the codebase instead of loading config once at startup.
`,
  [
    quiz({
      slug: 'quiz-argv-layout',
      prompt: 'For `node build.mjs --fast src/`, what is `process.argv[2]`?',
      options: ["`'node'`", "`'build.mjs'`", "`'--fast'`", "`'src/'`"],
      answer: 2,
      explanation:
        'argv[0] is the node executable path and argv[1] is the script path; user arguments begin at index 2. That fixed two-slot prefix is why `process.argv.slice(2)` opens virtually every Node CLI ever written.',
    }),
    quiz({
      slug: 'quiz-env-strings',
      prompt: 'With `PORT=3000 DEBUG=false node app.mjs`, what are `typeof process.env.PORT` and the truthiness of `process.env.DEBUG`?',
      options: [
        "`'number'`, and falsy",
        "`'string'`, and truthy: `'false'` is not empty",
        "`'string'`, and falsy",
        "`'boolean'`, and falsy, because Node parses true and false",
      ],
      answer: 1,
      explanation:
        "Environment variables are always strings — there is no type information in the environment. `'false'` is a non-empty string, hence truthy, which is why `if (env.DEBUG)` is a classic production bug. Booleans and numbers must be parsed explicitly.",
    }),
    quiz({
      slug: 'quiz-env-param',
      prompt: 'Why do the functions in this lesson take `env` as a PARAMETER instead of reading `process.env` inside?',
      options: [
        'process.env is read-only',
        'Tests can pass a plain object instead of changing the real environment',
        'It is faster',
        'process.env is not available in ES modules, only in CommonJS files loaded by require',
      ],
      answer: 1,
      explanation:
        'A function that reads globals can only be tested by mutating those globals — which leaks between tests and hides the dependency. Passing env in makes the dependency explicit and the function pure: same input object, same answer, forever. The real `process.env` gets passed exactly once, at the entry point.',
    }),
    outputEx({
      slug: 'output-config-load',
      code: code`
        function loadConfig(env) {
          const port = /^\\d+$/.test(env.PORT ?? '') ? Number(env.PORT) : 3000;
          const debug = (env.DEBUG ?? '').toLowerCase() === 'true';
          return { port, debug };
        }
        const fakeEnv = { PORT: '8080', DEBUG: 'false' };
        const config = loadConfig(fakeEnv);
        console.log(config.port);
        console.log(config.debug);
        console.log(loadConfig({}).port);
      `,
      explanation:
        "The valid PORT string parses to the number 8080. DEBUG is the string 'false', and the explicit comparison against 'true' correctly yields the boolean false — truthiness would have said true. The empty env falls back to 3000. Note the function runs against a plain object; no real environment involved.",
    }),
    ...variants(
      [
        {
          slug: 'slice-args',
          fn: 'sliceArgs',
          desc: "extracts the user arguments from a full argv array (drop the node binary and script path): `sliceArgs(['node', 'app.mjs', '--fast', 'x'])` → `['--fast', 'x']`",
          cases: [
            { args: [['node', 'app.mjs', '--fast', 'x']], expect: ['--fast', 'x'] },
            { args: [['node', 'app.mjs']], expect: [] },
          ],
          difficulty: 1,
          starter: 'export function sliceArgs(argv) {\n  // your code here\n}\n',
          sol: 'export function sliceArgs(argv) {\n  return argv.slice(2);\n}',
          hint: 'The first two entries are always node and the script.',
          why: 'slice(2) skips the fixed prefix and copies the rest — the canonical first line of a CLI. Everything downstream of this call works with "the user’s arguments" and never thinks about the prefix again.',
        },
        {
          slug: 'env-keys',
          fn: 'envKeys',
          desc: 'returns the sorted list of variable names in an env object: `envKeys({ B: "2", A: "1" })` → `["A", "B"]`',
          cases: [
            { args: [{ B: '2', A: '1' }], expect: ['A', 'B'] },
            { args: [{}], expect: [] },
          ],
          difficulty: 1,
          starter: 'export function envKeys(env) {\n  // your code here\n}\n',
          sol: 'export function envKeys(env) {\n  return Object.keys(env).sort();\n}',
          hint: 'Object.keys, then sort for a deterministic order.',
          why: 'env is a plain(ish) object, so object tools apply. Sorting matters whenever you print or diff environments — the OS gives you keys in arbitrary order, and deterministic output is what makes logs comparable.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: p.difficulty,
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'env-string',
          fn: 'envString',
          desc: "reads a string variable with a fallback: return `env[key]` when it is a non-empty string, else `fallback`. `envString({ HOST: 'db.local' }, 'HOST', 'localhost')` → `'db.local'`; missing or empty → the fallback",
          cases: [
            { args: [{ HOST: 'db.local' }, 'HOST', 'localhost'], expect: 'db.local' },
            { args: [{}, 'HOST', 'localhost'], expect: 'localhost' },
            { args: [{ HOST: '' }, 'HOST', 'localhost'], expect: 'localhost' },
          ],
          starter: 'export function envString(env, key, fallback) {\n  // your code here\n}\n',
          sol: code`
            export function envString(env, key, fallback) {
              const value = env[key];
              if (typeof value === 'string' && value.length > 0) return value;
              return fallback;
            }
          `,
          hint: 'Missing AND empty-string both mean "use the fallback" — check both.',
          hint2: "const v = env[key]; return v === undefined || v === '' ? fallback : v;",
          why: 'Treating the empty string as absent is a deliberate policy: `HOST=` in a shell or a blank field in a dashboard produces `""`, and silently connecting to host "" helps nobody. Small env helpers encode these judgment calls once.',
        },
        {
          slug: 'env-int',
          fn: 'envInt',
          desc: "reads an integer variable: if `env[key]` is a string of pure digits, return it as a number, else return `fallback`. `envInt({ PORT: '8080' }, 'PORT', 3000)` → `8080`; `'abc'`, `'80.5'`, or missing → `fallback`",
          cases: [
            { args: [{ PORT: '8080' }, 'PORT', 3000], expect: 8080 },
            { args: [{ PORT: 'abc' }, 'PORT', 3000], expect: 3000 },
            { args: [{ PORT: '80.5' }, 'PORT', 3000], expect: 3000 },
            { args: [{}, 'PORT', 3000], expect: 3000 },
          ],
          starter: 'export function envInt(env, key, fallback) {\n  // digits-only check, then Number\n}\n',
          sol: code`
            export function envInt(env, key, fallback) {
              const raw = env[key];
              if (typeof raw !== 'string' || !/^\\d+$/.test(raw)) return fallback;
              return Number(raw);
            }
          `,
          hint: 'Validate the string with /^\\d+$/ BEFORE converting — Number("abc") is NaN, not an error.',
          hint2: "const v = env[key]; return typeof v === 'string' && /^\\d+$/.test(v) ? Number(v) : fallback;",
          why: 'The strict digit regex rejects everything Number() would mangle quietly (NaN from "abc", 80.5 from a typo). Falling back instead of crashing is the right default for optional config; required config is the requireEnv drill’s job.',
        },
        {
          slug: 'env-bool',
          fn: 'envBool',
          desc: "reads a boolean variable: case-insensitive `'true'` or `'1'` → `true`; `'false'` or `'0'` → `false`; anything else (including missing) → `fallback`",
          cases: [
            { args: [{ DEBUG: 'true' }, 'DEBUG', false], expect: true },
            { args: [{ DEBUG: 'TRUE' }, 'DEBUG', false], expect: true },
            { args: [{ DEBUG: '0' }, 'DEBUG', true], expect: false },
            { args: [{ DEBUG: 'yes' }, 'DEBUG', false], expect: false },
            { args: [{}, 'DEBUG', true], expect: true },
          ],
          starter: 'export function envBool(env, key, fallback) {\n  // your code here\n}\n',
          sol: code`
            export function envBool(env, key, fallback) {
              const raw = env[key];
              if (typeof raw !== 'string') return fallback;
              const lower = raw.toLowerCase();
              if (lower === 'true' || lower === '1') return true;
              if (lower === 'false' || lower === '0') return false;
              return fallback;
            }
          `,
          hint: 'Lowercase once, then two accept-lists; everything unrecognized falls back.',
          hint2: "const v = String(env[key] ?? '').toLowerCase(); if (['true', '1', 'yes'].includes(v)) return true; ... (use the exact lists in the prompt).",
          why: "This function exists because `if (env.DEBUG)` is wrong — the string 'false' is truthy. Accepting the four conventional spellings and falling back on anything else ('yes', 'on', typos) is stricter than coercion and far more predictable.",
        },
        {
          slug: 'env-list',
          fn: 'envList',
          desc: "reads a comma-separated list: split `env[key]` on commas, trim each piece, drop empties. Missing variable → `[]`. `envList({ TAGS: 'a, b ,c' }, 'TAGS')` → `['a', 'b', 'c']`",
          cases: [
            { args: [{ TAGS: 'a, b ,c' }, 'TAGS'], expect: ['a', 'b', 'c'] },
            { args: [{ TAGS: '' }, 'TAGS'], expect: [] },
            { args: [{}, 'TAGS'], expect: [] },
            { args: [{ TAGS: 'solo' }, 'TAGS'], expect: ['solo'] },
          ],
          starter: 'export function envList(env, key) {\n  // split, trim, filter\n}\n',
          sol: code`
            export function envList(env, key) {
              const raw = env[key];
              if (typeof raw !== 'string') return [];
              return raw
                .split(',')
                .map((part) => part.trim())
                .filter((part) => part.length > 0);
            }
          `,
          hint: "''.split(',') is [''] — the filter step is what makes the empty case come out right.",
          hint2: "(env[key] ?? '').split(',').map((s) => s.trim()).filter(Boolean)",
          why: "The split→trim→filter pipeline absorbs all the ways humans write lists ('a, b ,c', trailing commas, empty string). The subtle case: splitting an empty string yields [''], one empty piece — the length filter is what turns that into a clean [].",
        },
        {
          slug: 'require-env',
          fn: 'requireEnv',
          desc: 'returns the sorted list of required variable names that are missing or blank (absent, empty, or whitespace-only values all count as missing): `requireEnv({ A: "1", B: "  " }, ["A", "B", "C"])` → `["B", "C"]`. All present → `[]`',
          cases: [
            { args: [{ A: '1', B: '  ' }, ['A', 'B', 'C']], expect: ['B', 'C'] },
            { args: [{ A: '1' }, ['A']], expect: [] },
            { args: [{}, []], expect: [] },
          ],
          starter: 'export function requireEnv(env, required) {\n  // your code here\n}\n',
          sol: code`
            export function requireEnv(env, required) {
              return required
                .filter((key) => {
                  const value = env[key];
                  return typeof value !== 'string' || value.trim().length === 0;
                })
                .sort();
            }
          `,
          hint: 'filter the required list by "missing or blank", then sort.',
          hint2: "return required.filter((k) => (env[k] ?? '').trim() === '').sort();",
          why: 'Startup should fail fast with the FULL list of missing variables — one deploy, one complete error message, instead of crash-fix-crash-fix. This is requireKeys from the TypeScript course specialized to the env convention where blank means unset.',
        },
        {
          slug: 'select-mode',
          fn: 'selectMode',
          desc: "maps NODE_ENV to a mode: `'production'` → `'prod'`, `'test'` → `'test'`, anything else or missing → `'dev'`. Signature: `selectMode(env)`",
          cases: [
            { args: [{ NODE_ENV: 'production' }], expect: 'prod' },
            { args: [{ NODE_ENV: 'test' }], expect: 'test' },
            { args: [{ NODE_ENV: 'staging' }], expect: 'dev' },
            { args: [{}], expect: 'dev' },
          ],
          starter: 'export function selectMode(env) {\n  // your code here\n}\n',
          sol: code`
            export function selectMode(env) {
              if (env.NODE_ENV === 'production') return 'prod';
              if (env.NODE_ENV === 'test') return 'test';
              return 'dev';
            }
          `,
          hint: 'Two exact matches and a default.',
          hint2: "if (env.NODE_ENV === 'production') return 'prod'; if (env.NODE_ENV === 'test') return 'test'; return the default the prompt names.",
          why: 'Normalizing NODE_ENV once, at the edge, into a closed set of modes means the rest of the app switches on three known values instead of string-matching a free-form variable in twenty places. Defaulting to dev (the safest mode to be wrong in) is the conventional choice.',
        },
        {
          slug: 'redact-env',
          fn: 'redactEnv',
          desc: "returns a copy of the env object where every key listed in `secrets` that is present has its value replaced by `'***'` (other keys untouched, original not mutated): `redactEnv({ PORT: '80', TOKEN: 'abc' }, ['TOKEN', 'KEY'])` → `{ PORT: '80', TOKEN: '***' }`",
          cases: [
            { args: [{ PORT: '80', TOKEN: 'abc' }, ['TOKEN', 'KEY']], expect: { PORT: '80', TOKEN: '***' } },
            { args: [{ A: '1' }, []], expect: { A: '1' } },
            { args: [{}, ['TOKEN']], expect: {} },
          ],
          starter: 'export function redactEnv(env, secrets) {\n  // copy first, then overwrite the present secrets\n}\n',
          sol: code`
            export function redactEnv(env, secrets) {
              const out = { ...env };
              for (const key of secrets) {
                if (Object.hasOwn(out, key)) {
                  out[key] = '***';
                }
              }
              return out;
            }
          `,
          hint: 'Spread-copy, then loop the secrets list, overwriting only keys that exist.',
          hint2: "const out = { ...env }; for (const k of secrets) if (k in out) out[k] = '***'; return out;",
          why: 'You redact before logging: printing the raw environment into a log aggregator is a classic token leak. The hasOwn guard keeps absent secrets from materializing as `KEY: "***"` — which would itself be misinformation about what was configured.',
        },
        {
          slug: 'env-prefix',
          fn: 'envPrefix',
          desc: "collects the variables starting with a prefix into an object with the prefix STRIPPED and the remainder lowercased: `envPrefix({ APP_PORT: '80', APP_HOST: 'x', OTHER: '1' }, 'APP_')` → `{ port: '80', host: 'x' }`",
          cases: [
            { args: [{ APP_PORT: '80', APP_HOST: 'x', OTHER: '1' }, 'APP_'], expect: { port: '80', host: 'x' } },
            { args: [{ OTHER: '1' }, 'APP_'], expect: {} },
            { args: [{}, 'APP_'], expect: {} },
          ],
          starter: 'export function envPrefix(env, prefix) {\n  // filter keys by startsWith, strip, lowercase\n}\n',
          sol: code`
            export function envPrefix(env, prefix) {
              const out = {};
              for (const key of Object.keys(env)) {
                if (key.startsWith(prefix)) {
                  out[key.slice(prefix.length).toLowerCase()] = env[key];
                }
              }
              return out;
            }
          `,
          hint: 'startsWith to filter, slice(prefix.length) to strip, toLowerCase to normalize.',
          hint2: "Object.fromEntries(Object.entries(env).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length).toLowerCase(), v]))",
          why: 'Prefix namespacing (APP_*, VITE_*, NEXT_PUBLIC_*) is how tools carve their slice out of a shared environment. Stripping and lowercasing at the boundary converts the SCREAMING_ENV convention into ordinary object keys the rest of the code can use directly.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}. It must read ONLY from its parameters — never from the real \`process.env\`.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'has-flag',
          fn: 'hasFlag',
          desc: "checks whether the args list (already sliced past node and the script) contains the flag `--<name>`: `hasFlag(['--force', 'x'], 'force')` → `true`",
          cases: [
            { args: [['--force', 'x'], 'force'], expect: true },
            { args: [['x'], 'force'], expect: false },
            { args: [['--forceful'], 'force'], expect: false },
          ],
          starter: 'export function hasFlag(args, name) {\n  // your code here\n}\n',
          sol: "export function hasFlag(args, name) {\n  return args.includes('--' + name);\n}",
          hint: "Build the exact token '--' + name and use includes — not startsWith.",
          hint2: "return argv.includes('--' + name);",
          why: "The exact-token comparison is the point of the third test: startsWith('--force') would wrongly match '--forceful'. Whole-token matching is the boring, correct way to detect flags.",
        },
        {
          slug: 'get-option',
          fn: 'getOption',
          desc: "finds the value following `--<name>` in a space-separated option style: `getOption(['--out', 'dist', '-v'], 'out')` → `'dist'`. Return `null` when the flag is absent, is the last token, or the next token starts with `--`",
          cases: [
            { args: [['--out', 'dist', '-v'], 'out'], expect: 'dist' },
            { args: [['--out'], 'out'], expect: null },
            { args: [['--out', '--fast'], 'out'], expect: null },
            { args: [['dist'], 'out'], expect: null },
          ],
          starter: 'export function getOption(args, name) {\n  // indexOf, then inspect the next token\n}\n',
          sol: code`
            export function getOption(args, name) {
              const i = args.indexOf('--' + name);
              if (i === -1) return null;
              const next = args[i + 1];
              if (next === undefined || next.startsWith('--')) return null;
              return next;
            }
          `,
          hint: 'Three ways to fail: flag missing, nothing after it, another flag after it. Guard each.',
          hint2: "const i = argv.indexOf('--' + name); const v = argv[i + 1]; return i === -1 || v === undefined || v.startsWith('-') ? null : v;",
          why: 'The dangerous bug here is `--out --fast` silently consuming "--fast" as the output path. Checking that the following token is not itself a flag converts a corrupt-output bug into a clean "missing value" null the caller can report.',
        },
        {
          slug: 'positionals',
          fn: 'positionals',
          desc: "returns the tokens that are NOT options — everything that does not start with `-` — in order (this simple model assumes options use the `--key=value` form): `positionals(['build', '--fast', 'src'])` → `['build', 'src']`",
          cases: [
            { args: [['build', '--fast', 'src']], expect: ['build', 'src'] },
            { args: [['--a=1', '-v']], expect: [] },
            { args: [[]], expect: [] },
          ],
          starter: 'export function positionals(args) {\n  // your code here\n}\n',
          sol: "export function positionals(args) {\n  return args.filter((arg) => !arg.startsWith('-'));\n}",
          hint: 'filter on startsWith("-") — negated.',
          hint2: "return argv.filter((a) => !a.startsWith('-'));",
          why: 'Positional vs option is the first classification every argument parser makes. The stated assumption (values attach with `=`) is what keeps a one-line filter correct — parsers that allow `--out dist` need the stateful scan you wrote in getOption.',
        },
        {
          slug: 'parse-kv-args',
          fn: 'parseKeyValueArgs',
          desc: "collects `--key=value` tokens into an object, splitting at the FIRST `=` only (values may contain `=`), ignoring all other tokens: `parseKeyValueArgs(['--a=1', 'x', '--msg=a=b'])` → `{ a: '1', msg: 'a=b' }`",
          cases: [
            { args: [['--a=1', 'x', '--msg=a=b']], expect: { a: '1', msg: 'a=b' } },
            { args: [['--flag']], expect: {} },
            { args: [[]], expect: {} },
          ],
          starter: 'export function parseKeyValueArgs(args) {\n  // startsWith("--"), includes("="), split at the FIRST "="\n}\n',
          sol: code`
            export function parseKeyValueArgs(args) {
              const out = {};
              for (const arg of args) {
                if (!arg.startsWith('--')) continue;
                const eq = arg.indexOf('=');
                if (eq === -1) continue;
                const key = arg.slice(2, eq);
                out[key] = arg.slice(eq + 1);
              }
              return out;
            }
          `,
          nudge: "Each argument is key=value; only the first = separates the key from the value.",
          hint: "indexOf('=') + two slices splits at the first = — .split('=') would shred values containing =.",
          why: "Splitting at the FIRST separator is a recurring parsing rule (env files, HTTP headers, cookies all share it): `--msg=a=b` means key msg, value 'a=b'. `split('=')` would give three pieces and lose data; indexOf + slice keeps the remainder intact.",
        },
        {
          slug: 'count-verbosity',
          fn: 'countVerbosity',
          desc: "counts verbosity: each `-v` token adds 1 and each `--verbose` token adds 1. `countVerbosity(['-v', '-v', 'x'])` → `2`; no such tokens → `0`",
          cases: [
            { args: [['-v', '-v', 'x']], expect: 2 },
            { args: [['--verbose', '-v']], expect: 2 },
            { args: [['build']], expect: 0 },
          ],
          starter: 'export function countVerbosity(args) {\n  // your code here\n}\n',
          sol: code`
            export function countVerbosity(args) {
              let count = 0;
              for (const arg of args) {
                if (arg === '-v' || arg === '--verbose') count++;
              }
              return count;
            }
          `,
          nudge: "Count the arguments that are exactly one of the two verbose spellings from the prompt; other flags do not count.",
          hint: 'A counter over exact matches of the two spellings.',
          why: 'Repeatable flags (`-v -v` = extra loud) are a CLI convention worth knowing — the parse is a tally, and the consumer compares `verbosity >= 2`. Counting tokens rather than setting a boolean preserves the information.',
        },
        {
          slug: 'split-double-dash',
          fn: 'splitAtDoubleDash',
          desc: "splits args at the first bare `--` separator (the convention for \"everything after this goes to a child command\"): `splitAtDoubleDash(['run', '--', '--help'])` → `[['run'], ['--help']]`. No separator → `[allArgs, []]` (copies, not the original array)",
          cases: [
            { args: [['run', '--', '--help']], expect: [['run'], ['--help']] },
            { args: [['a', 'b']], expect: [['a', 'b'], []] },
            { args: [['--']], expect: [[], []] },
          ],
          starter: 'export function splitAtDoubleDash(args) {\n  // indexOf("--"), then two slices\n}\n',
          sol: code`
            export function splitAtDoubleDash(args) {
              const i = args.indexOf('--');
              if (i === -1) return [args.slice(), []];
              return [args.slice(0, i), args.slice(i + 1)];
            }
          `,
          hint: 'The separator itself belongs to neither half.',
          hint2: "const i = argv.indexOf('--'); return i === -1 ? [argv.slice(), []] : [argv.slice(0, i), argv.slice(i + 1)]; (match the prompt's return shape).",
          why: "The bare `--` is how `npm run test -- --watch` passes flags THROUGH one tool to another; after it, nothing is interpreted. Returning `args.slice()` (a copy) in the no-separator case keeps the function's contract uniform: callers always own the arrays they get back.",
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'load-config',
      title: 'loadConfig',
      prompt:
        "Export `loadConfig(env)` that assembles typed config from an env object: `port` from `PORT` (digits-only string → number, else 3000), `debug` from `DEBUG` (case-insensitive 'true'/'1' → true, 'false'/'0' → false, else false), and `name` from `APP_NAME` (non-empty string, else 'app'). Return `{ port, debug, name }`.",
      fn: 'loadConfig',
      cases: [
        { args: [{ PORT: '8080', DEBUG: 'true', APP_NAME: 'api' }], expect: { port: 8080, debug: true, name: 'api' } },
        { args: [{}], expect: { port: 3000, debug: false, name: 'app' } },
        { args: [{ PORT: 'abc', DEBUG: 'FALSE', APP_NAME: '' }], expect: { port: 3000, debug: false, name: 'app' } },
      ],
      difficulty: 2,
      starter: 'export function loadConfig(env) {\n  // combine the envInt / envBool / envString rules\n}\n',
      solution: code`
        export function loadConfig(env) {
          const port = typeof env.PORT === 'string' && /^\\d+$/.test(env.PORT) ? Number(env.PORT) : 3000;
          let debug = false;
          if (typeof env.DEBUG === 'string') {
            const lower = env.DEBUG.toLowerCase();
            if (lower === 'true' || lower === '1') debug = true;
          }
          const name = typeof env.APP_NAME === 'string' && env.APP_NAME.length > 0 ? env.APP_NAME : 'app';
          return { port, debug, name };
        }
      `,
      hints: [
        'Each field is one of the three reader patterns you just wrote.',
        'One typed config object built at startup, passed around — never scattered process.env reads.',
      ],
      explanation:
        'This is the function every service has (often named config.js): all environment parsing in one place, producing a fully-typed, fully-defaulted object. Downstream code receives `config.port` as a real number and never sees a raw string again — the untyped world ends at this function, exactly like parseSettings ended it for JSON.',
    }),
    ...processEnvExtras,
    codeEx({
      slug: 'parse-args-challenge',
      title: 'Challenge: parseArgs',
      prompt: code`
        Export \`parseArgs(args)\` (args already sliced past node/script) returning \`{ flags, positionals }\`:
        - A token starting with \`--\` that contains \`=\` → \`flags[key] = value\` (strip the \`--\`, split at the FIRST \`=\`).
        - A token starting with \`--\` without \`=\` → \`flags[key] = true\`.
        - Every other token → appended to \`positionals\` in order.
        Example: \`parseArgs(['build', '--fast', '--out=dist', 'src'])\` → \`{ flags: { fast: true, out: 'dist' }, positionals: ['build', 'src'] }\`.
      `,
      difficulty: 3,
      starter: code`
        export function parseArgs(args) {
          // your code here
        }
      `,
      solution: code`
        export function parseArgs(args) {
          const flags = {};
          const positionals = [];
          for (const arg of args) {
            if (arg.startsWith('--')) {
              const eq = arg.indexOf('=');
              if (eq === -1) {
                flags[arg.slice(2)] = true;
              } else {
                flags[arg.slice(2, eq)] = arg.slice(eq + 1);
              }
            } else {
              positionals.push(arg);
            }
          }
          return { flags, positionals };
        }
      `,
      tests: [
        {
          name: 'mixed flags and positionals',
          code: "assert.equal(typeof mod.parseArgs, 'function', 'export parseArgs'); assert.deepStrictEqual(mod.parseArgs(['build', '--fast', '--out=dist', 'src']), { flags: { fast: true, out: 'dist' }, positionals: ['build', 'src'] });",
        },
        { name: 'boolean flags become true', code: "assert.deepStrictEqual(mod.parseArgs(['--force']), { flags: { force: true }, positionals: [] });" },
        { name: 'value may contain =', code: "assert.deepStrictEqual(mod.parseArgs(['--filter=a=b']).flags, { filter: 'a=b' });" },
        { name: 'empty input', code: 'assert.deepStrictEqual(mod.parseArgs([]), { flags: {}, positionals: [] });' },
        { name: 'later duplicate flag wins', code: "assert.deepStrictEqual(mod.parseArgs(['--out=a', '--out=b']).flags, { out: 'b' });" },
        { name: 'single-dash tokens are positionals in this grammar', code: "assert.deepStrictEqual(mod.parseArgs(['-v', 'x']), { flags: {}, positionals: ['-v', 'x'] });" },
      ],
      hints: [
        'One loop, three branches: --key=value, --key, everything else.',
        'Split at the FIRST = with indexOf + slices.',
        'The grammar is deliberately small — single-dash handling is out of scope, and the test pins that.',
      ],
      explanation:
        'A real argument parser is just the drills composed: classify each token (the positionals filter), split key=value at the first separator (parseKeyValueArgs), boolean flags as presence (hasFlag). Defining a SMALL grammar precisely — and writing a test for what is deliberately out of scope, like `-v` — is more valuable than half-supporting every convention. Node’s built-in `util.parseArgs` does this for production code; now you know what it is doing.',
    }),
  ]
);

// ---------- Lesson: paths-and-urls ----------

const pathsUrlsLesson = lesson(
  'paths-and-urls',
  'Paths and URLs',
  `
## Stop gluing strings together

File paths and URLs look like strings, but both have structure and sharp edges — separators differ by OS, \`..\` segments collapse, query strings need escaping. Node gives you a real API for each.

### node:path — use the posix flavor

\`\`\`js
import { posix } from 'node:path';

posix.join('src', 'lib', 'a.js');   // 'src/lib/a.js'
posix.join('a', '..', 'b');         // 'b'      — join normalizes
posix.basename('/var/log/app.log'); // 'app.log'
posix.extname('archive.tar.gz');    // '.gz'    — only the LAST extension
posix.dirname('/var/log/app.log');  // '/var/log'
\`\`\`

Why \`posix\` instead of the default export? The default adapts to the host OS — \`path.join\` emits backslashes on Windows — so code (and tests!) silently behave differently per machine. The \`posix\` namespace always uses \`/\`, which is also what URLs, zip entries, and git paths use. **In this course, always \`import { posix } from 'node:path'\`.**

### The URL class

\`\`\`js
const url = new URL('https://api.example.com:8080/users/42?sort=name&page=2');
url.hostname               // 'api.example.com'
url.port                   // '8080'  (a STRING; '' when none)
url.pathname               // '/users/42'
url.searchParams.get('sort')   // 'name'
url.searchParams.get('nope')   // null
\`\`\`

\`new URL\` parses once into named parts — no regex, correct escaping. \`searchParams\` is a live map: \`.get\` returns \`string | null\` (never a number!), \`.set\` updates it, and \`url.toString()\` reserializes.

### Common mistakes

- \`base + '/' + file\` — doubles or drops slashes at the seam. Use join.
- Parsing query strings with \`split('&')\` — breaks on encoding. Use searchParams.
- Forgetting \`extname\` gives only \`.gz\` for \`.tar.gz\`, and \`''\` for dotfiles like \`.env\`.
`,
  [
    quiz({
      slug: 'quiz-why-posix',
      prompt: 'Why do these exercises require `import { posix } from "node:path"` instead of the default `path` export?',
      options: [
        'posix is faster',
        'The default export uses backslashes on Windows; posix always uses `/`',
        'The default export cannot join more than two path segments in one call on Windows',
        'posix supports URLs too',
      ],
      answer: 1,
      explanation:
        'path.join("a", "b") is "a\\\\b" on Windows and "a/b" elsewhere — a portability landmine for anything that stores, compares, or transmits paths. posix pins the behavior. (win32 exists for the opposite pin.) Rule of thumb: OS-flavored paths only at the actual filesystem boundary.',
    }),
    quiz({
      slug: 'quiz-extname',
      prompt: "What does `posix.extname('archive.tar.gz')` return?",
      options: ["`'.tar.gz'`", "`'.gz'`", "`'tar.gz'`", "`''`"],
      answer: 1,
      explanation:
        'extname returns from the LAST dot onward — one extension, with its dot. Multi-extension files like .tar.gz need two extname calls or your own logic; and dotfiles like `.env` return "" because the leading dot marks a hidden file, not an extension.',
    }),
    quiz({
      slug: 'quiz-searchparams',
      prompt: "For `new URL('https://x.io/a?page=2')`, what is `url.searchParams.get('page')` — and `.get('missing')`?",
      options: [
        '`2` and `undefined`',
        "`'2'` and `null`",
        "`'2'` and it throws",
        '`2` and `null`',
      ],
      answer: 1,
      explanation:
        'Query parameters are always strings — like env vars, the wire has no types — so numeric params need explicit parsing. Missing keys are null (not undefined), one more reason the "| null" convention keeps appearing in boundary code.',
    }),
    outputEx({
      slug: 'output-posix-url',
      code: code`
        import { posix } from 'node:path';

        const full = posix.join('uploads', 'avatars', 'ada.png');
        console.log(full);
        console.log(posix.extname(full));
        console.log(posix.basename(full, '.png'));

        const url = new URL('https://api.example.com/users/42?sort=name');
        console.log(url.pathname);
        console.log(url.searchParams.get('sort'));
      `,
      explanation:
        "join assembles with forward slashes (uploads/avatars/ada.png); extname takes the last dot onward (.png); basename with a second argument strips that suffix (ada). The URL parses into pathname (/users/42) and searchParams (sort → 'name') without any manual string surgery.",
    }),
    ...variants(
      [
        {
          slug: 'join-all',
          fn: 'joinAll',
          desc: "joins path segments with `posix.join`: `joinAll(['src', 'lib', 'a.js'])` → `'src/lib/a.js'` — including the normalization join performs on `..`",
          cases: [
            { args: [['src', 'lib', 'a.js']], expect: 'src/lib/a.js' },
            { args: [['/var', 'log/', 'app.log']], expect: '/var/log/app.log' },
            { args: [['a', '..', 'b']], expect: 'b' },
          ],
          starter: "import { posix } from 'node:path';\n\nexport function joinAll(parts) {\n  // spread parts into posix.join\n}\n",
          sol: "import { posix } from 'node:path';\n\nexport function joinAll(parts) {\n  return posix.join(...parts);\n}",
          hint: 'posix.join takes variadic arguments — spread the array in.',
          hint2: "return path.posix.join(...parts);",
          why: 'join fixes the seams (no doubled slashes from "log/") AND normalizes: `a/../b` collapses to `b`. That normalization is also why joining untrusted input needs care — "../" can climb out of a directory, the classic path-traversal attack.',
        },
        {
          slug: 'file-name',
          fn: 'fileName',
          desc: "returns the final segment of a path (`posix.basename`): `fileName('/var/log/app.log')` → `'app.log'`",
          cases: [
            { args: ['/var/log/app.log'], expect: 'app.log' },
            { args: ['README.md'], expect: 'README.md' },
            { args: ['/var/log/'], expect: 'log' },
          ],
          starter: "import { posix } from 'node:path';\n\nexport function fileName(p) {\n  // your code here\n}\n",
          sol: "import { posix } from 'node:path';\n\nexport function fileName(p) {\n  return posix.basename(p);\n}",
          hint: 'basename is the tool; note what it does with a trailing slash.',
          hint2: "return path.posix.basename(p);",
          why: 'basename handles the edge a hand-rolled split would fumble: a trailing slash ("/var/log/") still yields "log", not an empty string. Letting the library own the edge cases is the whole argument for using it.',
        },
        {
          slug: 'ext-of',
          fn: 'extOf',
          desc: "returns a path's extension via `posix.extname` — the exercise is knowing its edge cases: `extOf('a/b.tar.gz')` → `'.gz'`, `extOf('Makefile')` → `''`, `extOf('.env')` → `''`",
          cases: [
            { args: ['a/b.tar.gz'], expect: '.gz' },
            { args: ['Makefile'], expect: '' },
            { args: ['.env'], expect: '' },
            { args: ['photo.JPG'], expect: '.JPG' },
          ],
          starter: "import { posix } from 'node:path';\n\nexport function extOf(p) {\n  // your code here\n}\n",
          sol: "import { posix } from 'node:path';\n\nexport function extOf(p) {\n  return posix.extname(p);\n}",
          hint: 'One call — the test cases document the behavior you are learning.',
          hint2: "return path.posix.extname(p);",
          why: 'Three behaviors worth memorizing: only the last extension (.gz), empty for no dot, and empty for leading-dot files (.env is hidden, not extensionless-with-extension). Also note extname preserves case — compare lowercased when matching file types.',
        },
        {
          slug: 'dir-of',
          fn: 'dirOf',
          desc: "returns the directory part of a path (`posix.dirname`): `dirOf('/var/log/app.log')` → `'/var/log'`; a bare filename → `'.'`",
          cases: [
            { args: ['/var/log/app.log'], expect: '/var/log' },
            { args: ['file.txt'], expect: '.' },
            { args: ['/root.txt'], expect: '/' },
          ],
          starter: "import { posix } from 'node:path';\n\nexport function dirOf(p) {\n  // your code here\n}\n",
          sol: "import { posix } from 'node:path';\n\nexport function dirOf(p) {\n  return posix.dirname(p);\n}",
          hint: 'dirname; check the bare-filename and root cases in the tests.',
          hint2: "return path.posix.dirname(p);",
          why: "dirname's edges are conventions you want to know cold: a bare filename lives in '.' (the current directory) and a file at the root lives in '/'. Both come up immediately when you compute 'where do I write the sibling file'.",
        },
        {
          slug: 'name-without-ext',
          fn: 'nameWithoutExt',
          desc: "returns the file name with its (last) extension removed: `nameWithoutExt('/var/app.log')` → `'app'`, `nameWithoutExt('a.tar.gz')` → `'a.tar'`. Hint: `posix.basename(p, posix.extname(p))`",
          cases: [
            { args: ['/var/app.log'], expect: 'app' },
            { args: ['a.tar.gz'], expect: 'a.tar' },
            { args: ['README'], expect: 'README' },
          ],
          starter: "import { posix } from 'node:path';\n\nexport function nameWithoutExt(p) {\n  // your code here\n}\n",
          sol: "import { posix } from 'node:path';\n\nexport function nameWithoutExt(p) {\n  return posix.basename(p, posix.extname(p));\n}",
          hint: "basename's optional second argument strips a trailing suffix.",
          hint2: "return path.posix.basename(p, path.posix.extname(p));",
          why: 'basename(p, suffix) strips the suffix only if present — feeding it extname(p) is the idiomatic "stem" one-liner. Composing two path functions beats a regex that would trip over dots in directory names.',
        },
        {
          slug: 'change-ext',
          fn: 'changeExt',
          desc: "swaps a file's extension (newExt includes the dot): `changeExt('/var/app.log', '.txt')` → `'/var/app.txt'`, `changeExt('notes', '.md')` → `'notes.md'`. Build it from dirname, basename, and extname, rejoining with posix.join",
          cases: [
            { args: ['/var/app.log', '.txt'], expect: '/var/app.txt' },
            { args: ['notes', '.md'], expect: 'notes.md' },
            { args: ['a/b.tar.gz', '.zip'], expect: 'a/b.tar.zip' },
          ],
          starter: "import { posix } from 'node:path';\n\nexport function changeExt(p, newExt) {\n  // dirname + stem + newExt, rejoined\n}\n",
          sol: code`
            import { posix } from 'node:path';

            export function changeExt(p, newExt) {
              const dir = posix.dirname(p);
              const stem = posix.basename(p, posix.extname(p));
              return posix.join(dir, stem + newExt);
            }
          `,
          hint: 'Decompose (dirname, stem), modify, rejoin with join — never string-replace the extension.',
          hint2: "const { dir, name } = path.posix.parse(p); return path.posix.join(dir, name + ext);",
          why: "Decompose→modify→rejoin is the safe pattern for every path edit. A naive `p.replace('.log', '.txt')` would also rewrite a directory named `build.log/`. Note join('.', 'notes.md') collapses to 'notes.md' — join cleans up the bare-filename case for you.",
        },
        {
          slug: 'normalize-slashes',
          fn: 'normalizeSlashes',
          desc: "converts Windows-style backslashes to forward slashes (for storing/communicating paths): `normalizeSlashes('src\\\\lib\\\\a.js')` → `'src/lib/a.js'`",
          cases: [
            { args: ['src\\lib\\a.js'], expect: 'src/lib/a.js' },
            { args: ['already/fine'], expect: 'already/fine' },
            { args: [''], expect: '' },
          ],
          starter: "export function normalizeSlashes(p) {\n  // your code here\n}\n",
          sol: "export function normalizeSlashes(p) {\n  return p.replaceAll('\\\\', '/');\n}",
          nudge: "Windows paths use backslashes; the result must contain only forward slashes.",
          hint: "replaceAll('\\\\', '/') — in source code one backslash is written as two.",
          why: 'When a Windows machine produces paths that will travel (into a zip, a URL, a database), forward slashes are the interchange format. The escaping is half the lesson: the string "\\\\" in source is ONE backslash at runtime.',
        },
        {
          slug: 'split-path',
          fn: 'splitPath',
          desc: "splits a posix path into its non-empty segments: `splitPath('/var/log/app.log')` → `['var', 'log', 'app.log']`; `splitPath('a/b/')` → `['a', 'b']`",
          cases: [
            { args: ['/var/log/app.log'], expect: ['var', 'log', 'app.log'] },
            { args: ['a/b/'], expect: ['a', 'b'] },
            { args: ['/'], expect: [] },
          ],
          starter: "export function splitPath(p) {\n  // split on '/' and drop empties\n}\n",
          sol: "export function splitPath(p) {\n  return p.split('/').filter((seg) => seg.length > 0);\n}",
          hint: 'Leading, trailing, and doubled slashes all produce empty pieces — filter them.',
          hint2: "return p.split('/').filter((s) => s !== '');",
          why: "split('/') on '/var/log' yields ['', 'var', 'log'] — the leading empty string is the artifact everyone forgets. Filtering empties handles leading, trailing, AND doubled slashes with one rule, giving you clean segments for breadcrumbs or routing.",
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}. Use \`import { posix } from 'node:path'\` where path logic is needed — never the OS-dependent default.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'host-of',
          fn: 'hostOf',
          desc: "extracts the hostname (no port) from a URL string: `hostOf('https://api.example.com:8080/x')` → `'api.example.com'`",
          cases: [
            { args: ['https://api.example.com:8080/x'], expect: 'api.example.com' },
            { args: ['http://localhost/'], expect: 'localhost' },
            { args: ["https://api.example.com:8080/x/extra"], expect: "api.example.com", label: 'another input' },
          ],
          starter: 'export function hostOf(url) {\n  // new URL(...), then the right property\n}\n',
          sol: 'export function hostOf(url) {\n  return new URL(url).hostname;\n}',
          hint: 'hostname excludes the port; host (no "name") includes it.',
          hint2: "return new URL(raw).hostname;",
          why: 'The near-twin properties are the lesson: `.hostname` is `api.example.com`, `.host` is `api.example.com:8080`. Picking the wrong one works fine until the first URL with an explicit port hits production.',
        },
        {
          slug: 'port-of',
          fn: 'portOf',
          desc: "returns the explicit port of a URL as a NUMBER, or `null` when none is specified: `portOf('https://x.io:8080/')` → `8080`; `portOf('https://x.io/')` → `null`",
          cases: [
            { args: ['https://x.io:8080/'], expect: 8080 },
            { args: ['https://x.io/'], expect: null },
            { args: ['http://localhost:3000/api'], expect: 3000 },
          ],
          starter: 'export function portOf(url) {\n  // url.port is a STRING, and "" when absent\n}\n',
          sol: code`
            export function portOf(url) {
              const port = new URL(url).port;
              return port === '' ? null : Number(port);
            }
          `,
          hint: "url.port is '' (empty string) for default ports — translate that to null and Number the rest.",
          hint2: "const { port } = new URL(raw); return port === '' ? null : Number(port);",
          why: "`url.port` is a string, and the DEFAULT port for the scheme comes back as '' — not '443'. Converting that awkward empty-string convention into `number | null` at the boundary is exactly the normalize-at-the-edge habit from the config lesson.",
        },
        {
          slug: 'path-of',
          fn: 'pathOf',
          desc: "returns the pathname of a URL (query and hash excluded): `pathOf('https://x.io/users/42?tab=posts')` → `'/users/42'`",
          cases: [
            { args: ['https://x.io/users/42?tab=posts'], expect: '/users/42' },
            { args: ['https://x.io'], expect: '/' },
            { args: ["https://x.io/users/42/extra?tab=posts"], expect: "/users/42/extra", label: 'another input' },
          ],
          starter: 'export function pathOf(url) {\n  // your code here\n}\n',
          sol: 'export function pathOf(url) {\n  return new URL(url).pathname;\n}',
          hint: 'pathname — and note what a URL with no path at all gives you.',
          hint2: "return new URL(raw).pathname;",
          why: "pathname already excludes query and hash — no manual split('?') needed. The no-path case normalizes to '/' (never the empty string), one of several small normalizations new URL() performs that hand-rolled parsing would each get wrong.",
        },
        {
          slug: 'path-segments',
          fn: 'pathSegments',
          desc: "returns the pathname's non-empty segments: `pathSegments('https://x.io/users/42/posts')` → `['users', '42', 'posts']`; root → `[]`",
          cases: [
            { args: ['https://x.io/users/42/posts'], expect: ['users', '42', 'posts'] },
            { args: ['https://x.io/'], expect: [] },
            { args: ["https://x.io/users/42/posts/extra"], expect: ["users","42","posts","extra"], label: 'another input' },
          ],
          starter: 'export function pathSegments(url) {\n  // pathname, then the splitPath trick\n}\n',
          sol: code`
            export function pathSegments(url) {
              return new URL(url).pathname.split('/').filter((seg) => seg.length > 0);
            }
          `,
          hint: 'Same split-and-filter as splitPath, applied to url.pathname.',
          hint2: "return new URL(raw).pathname.split('/').filter(Boolean);",
          why: 'URL paths and posix paths share the separator and therefore the splitting logic — splitPath reappears verbatim. Segments are the input to routing, which is exactly what the challenge at the end of this lesson builds.',
        },
        {
          slug: 'query-param',
          fn: 'queryParam',
          desc: "reads one query parameter: `queryParam('https://x.io/s?q=node&page=2', 'q')` → `'node'`; a missing key → `null`. URL decoding comes free: `?q=a%20b` reads as `'a b'`",
          cases: [
            { args: ['https://x.io/s?q=node&page=2', 'q'], expect: 'node' },
            { args: ['https://x.io/s?q=node', 'missing'], expect: null },
            { args: ['https://x.io/s?q=a%20b', 'q'], expect: 'a b' },
          ],
          starter: 'export function queryParam(url, key) {\n  // your code here\n}\n',
          sol: 'export function queryParam(url, key) {\n  return new URL(url).searchParams.get(key);\n}',
          hint: 'searchParams.get already returns string | null.',
          hint2: "return new URL(raw).searchParams.get(name);",
          why: "The %20 case is why you never split('&') by hand: searchParams decodes percent-escapes, plus-signs, and repeated keys per spec. The string-or-null return is the same honest-absence convention as every boundary function in this course.",
        },
        {
          slug: 'query-to-record',
          fn: 'queryToRecord',
          desc: "converts a URL's query string into a plain object (later duplicates of a key win): `queryToRecord('https://x.io/s?a=1&b=2')` → `{ a: '1', b: '2' }`; no query → `{}`",
          cases: [
            { args: ['https://x.io/s?a=1&b=2'], expect: { a: '1', b: '2' } },
            { args: ['https://x.io/s'], expect: {} },
            { args: ['https://x.io/s?x=1&x=2'], expect: { x: '2' } },
          ],
          starter: 'export function queryToRecord(url) {\n  // searchParams is iterable as [key, value] pairs\n}\n',
          sol: code`
            export function queryToRecord(url) {
              const out = {};
              for (const [key, value] of new URL(url).searchParams) {
                out[key] = value;
              }
              return out;
            }
          `,
          hint: 'for (const [key, value] of url.searchParams) — or Object.fromEntries(url.searchParams).',
          hint2: "return Object.fromEntries(new URL(raw).searchParams);",
          why: 'searchParams iterates as [key, value] pairs, so toRecord from the TS course applies directly (Object.fromEntries(searchParams) is the one-liner). The duplicate-key case is a real design decision — query strings legally repeat keys, and flattening to last-wins loses data you sometimes need (use getAll when you do).',
        },
        {
          slug: 'with-param',
          fn: 'withParam',
          desc: "returns the URL string with one query parameter set (added or replaced), using searchParams.set and toString: `withParam('https://x.io/list?page=1', 'page', '2')` → `'https://x.io/list?page=2'`",
          cases: [
            { args: ['https://x.io/list?page=1', 'page', '2'], expect: 'https://x.io/list?page=2' },
            { args: ['https://x.io/list', 'sort', 'name'], expect: 'https://x.io/list?sort=name' },
            { args: ['https://x.io/s?q=x', 'tag', 'a b'], expect: 'https://x.io/s?q=x&tag=a+b' },
          ],
          starter: 'export function withParam(url, key, value) {\n  // parse, set, toString\n}\n',
          sol: code`
            export function withParam(url, key, value) {
              const u = new URL(url);
              u.searchParams.set(key, value);
              return u.toString();
            }
          `,
          hint: 'parse → mutate the URL object → reserialize. Never string-concatenate ?/&.',
          hint2: "const url = new URL(raw); url.searchParams.set(key, value); return url.toString();",
          why: "Appending '?page=2' by hand requires knowing whether a ? already exists — the bug factory `set` eliminates, since it both adds and replaces. The third case shows serialization is handled too: the space becomes '+' per the query-string rules, with no encodeURIComponent bookkeeping on your side.",
        },
        {
          slug: 'is-https',
          fn: 'isHttps',
          desc: "reports whether a URL uses the https scheme: `isHttps('https://x.io')` → `true`, `isHttps('http://x.io')` → `false`. Note `url.protocol` INCLUDES the colon",
          cases: [
            { args: ['https://x.io'], expect: true },
            { args: ['http://x.io'], expect: false },
            { args: ['ftp://files.x.io'], expect: false },
          ],
          starter: 'export function isHttps(url) {\n  // your code here\n}\n',
          sol: "export function isHttps(url) {\n  return new URL(url).protocol === 'https:';\n}",
          hint: "Compare against 'https:' — with the colon.",
          hint2: "return new URL(raw).protocol === 'https:';",
          why: 'The colon in `protocol` ("https:") is a tiny spec detail that breaks the naive === "https" comparison every first time. Scheme checks like this gate cookie flags, redirects, and mixed-content rules, so the one-character bug has real consequences.',
        },
        {
          slug: 'origin-of',
          fn: 'originOf',
          desc: "returns a URL's origin — scheme + host + explicit port, no path or query: `originOf('https://x.io:8080/a/b?q=1')` → `'https://x.io:8080'`",
          cases: [
            { args: ['https://x.io:8080/a/b?q=1'], expect: 'https://x.io:8080' },
            { args: ['http://localhost/api'], expect: 'http://localhost' },
            { args: ["https://x.io:8080/a/b/extra?q=1"], expect: "https://x.io:8080", label: 'another input' },
          ],
          starter: 'export function originOf(url) {\n  // your code here\n}\n',
          sol: 'export function originOf(url) {\n  return new URL(url).origin;\n}',
          hint: 'The URL class has a ready-made property for this.',
          hint2: "return new URL(raw).origin;",
          why: 'Origin is THE security boundary of the web — CORS, cookies, and postMessage all compare origins, defined as exactly scheme+host+port. Having it as one canonical property means you never hand-assemble it (and never forget the port, the classic CORS-config bug).',
        },
        {
          slug: 'strip-query',
          fn: 'stripQuery',
          desc: "returns the URL without its query string and hash (scheme + host + pathname only): `stripQuery('https://x.io/a/b?q=1#top')` → `'https://x.io/a/b'`",
          cases: [
            { args: ['https://x.io/a/b?q=1#top'], expect: 'https://x.io/a/b' },
            { args: ['https://x.io/plain'], expect: 'https://x.io/plain' },
            { args: ["https://x.io/a/b/extra?q=1#top"], expect: "https://x.io/a/b/extra", label: 'another input' },
          ],
          starter: 'export function stripQuery(url) {\n  // origin + pathname\n}\n',
          sol: code`
            export function stripQuery(url) {
              const u = new URL(url);
              return u.origin + u.pathname;
            }
          `,
          hint: 'Recombine origin and pathname — the two parts you want to keep.',
          hint2: "const url = new URL(raw); return url.origin + url.pathname;",
          why: 'Stripping query and hash is how you log, cache-key, or deduplicate URLs without leaking tokens that ride in query strings. Rebuilding from parsed parts (origin + pathname) is safer than hunting for "?" by hand — the hash would otherwise survive a naive split.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}. Parse with the \`URL\` class — no manual string splitting of the URL itself.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'parse-url-parts',
      title: 'parseUrlParts',
      prompt:
        "Export `parseUrlParts(url)` returning `{ host, pathname, params }` where `host` is the hostname (no port), `pathname` is the path, and `params` is a plain object of the query parameters (later duplicates win). Example: `parseUrlParts('https://api.x.io:443/v1/users?limit=10')` → `{ host: 'api.x.io', pathname: '/v1/users', params: { limit: '10' } }`.",
      fn: 'parseUrlParts',
      cases: [
        { args: ['https://api.x.io/v1/users?limit=10&sort=name'], expect: { host: 'api.x.io', pathname: '/v1/users', params: { limit: '10', sort: 'name' } } },
        { args: ['http://localhost:3000/'], expect: { host: 'localhost', pathname: '/', params: {} } },
        { args: ["https://api.x.io/v1/users/extra?limit=10&sort=name"], expect: {"host":"api.x.io","pathname":"/v1/users/extra","params":{"limit":"10","sort":"name"}}, label: 'another input' },
      ],
      difficulty: 2,
      starter: 'export function parseUrlParts(url) {\n  // one new URL(), three reads\n}\n',
      solution: code`
        export function parseUrlParts(url) {
          const u = new URL(url);
          const params = {};
          for (const [key, value] of u.searchParams) {
            params[key] = value;
          }
          return { host: u.hostname, pathname: u.pathname, params };
        }
      `,
      hints: ['Parse once, read hostname/pathname, fold searchParams into an object.', "const u = new URL(raw); return { host: u.hostname, pathname: u.pathname, params: Object.fromEntries(u.searchParams) };"],
      explanation:
        'Parse once, then project the pieces you need into a plain serializable object — the URL-world version of a DTO mapper. Handlers receiving `{ host, pathname, params }` are trivially testable (it is just data) compared to handlers that re-parse raw URL strings themselves.',
    }),
    codeEx({
      slug: 'route-match-challenge',
      title: 'Challenge: routeMatch',
      prompt: code`
        Export \`routeMatch(pattern, pathname)\` — the heart of every web router. The pattern is a path like \`'/users/:id/posts/:postId'\` where \`:name\` segments are parameters. Compare it against a concrete pathname:
        - Split both into non-empty segments; different segment COUNTS → \`null\`.
        - A \`:name\` pattern segment matches any non-empty segment and captures it under \`name\`.
        - Any other pattern segment must match exactly, else \`null\`.
        - Full match → the params object (\`{}\` when the pattern has no parameters).
        Examples: \`routeMatch('/users/:id', '/users/42')\` → \`{ id: '42' }\`; \`routeMatch('/users/:id', '/posts/42')\` → \`null\`.
      `,
      difficulty: 3,
      starter: code`
        export function routeMatch(pattern, pathname) {
          // split both, compare segment by segment
        }
      `,
      solution: code`
        function segments(p) {
          return p.split('/').filter((seg) => seg.length > 0);
        }

        export function routeMatch(pattern, pathname) {
          const patParts = segments(pattern);
          const pathParts = segments(pathname);
          if (patParts.length !== pathParts.length) return null;
          const params = {};
          for (let i = 0; i < patParts.length; i++) {
            const pat = patParts[i];
            if (pat.startsWith(':')) {
              params[pat.slice(1)] = pathParts[i];
            } else if (pat !== pathParts[i]) {
              return null;
            }
          }
          return params;
        }
      `,
      tests: [
        { name: 'captures one param', code: "assert.equal(typeof mod.routeMatch, 'function', 'export routeMatch'); assert.deepStrictEqual(mod.routeMatch('/users/:id', '/users/42'), { id: '42' });" },
        { name: 'captures several params', code: "assert.deepStrictEqual(mod.routeMatch('/users/:id/posts/:postId', '/users/7/posts/99'), { id: '7', postId: '99' });" },
        { name: 'literal mismatch → null', code: "assert.equal(mod.routeMatch('/users/:id', '/posts/42'), null);" },
        { name: 'length mismatch → null', code: "assert.equal(mod.routeMatch('/users/:id', '/users/42/extra'), null); assert.equal(mod.routeMatch('/users/:id', '/users'), null);" },
        { name: 'static route matches with empty params', code: "assert.deepStrictEqual(mod.routeMatch('/health', '/health'), {});" },
        { name: 'trailing slash tolerated by segment splitting', code: "assert.deepStrictEqual(mod.routeMatch('/users/:id', '/users/42/'), { id: '42' });" },
      ],
      hints: [
        'Reuse the split-and-filter segmentation for BOTH inputs — that is what makes trailing slashes free.',
        'Length check first: it eliminates every partial-match headache up front.',
        "Per segment: ':'-prefixed captures (strip the colon for the key), anything else must === match.",
      ],
      explanation:
        'Express, Fastify, and friends all reduce to this: segment both strings, demand equal lengths, then walk once — capture on `:name`, demand equality otherwise. The early length check is what makes the loop simple (no bounds juggling, no partial matches), and filtering empty segments quietly normalizes trailing slashes, a routing papercut users hit daily. Returning `null` vs `{}` distinguishes "no match" from "matched with nothing captured" — a distinction a truthiness check would destroy, since `{}` is truthy but `null` is not.',
    }),
  ]
);

// ---------- Lesson: buffers-and-encoding ----------

const buffersLesson = lesson(
  'buffers-and-encoding',
  'Buffers and Encoding',
  `
## Bytes are not characters

A JavaScript string is a sequence of characters; what travels over networks and sits in files is a sequence of **bytes**. \`Buffer\` is Node's byte container, and encodings are the contracts for converting between the two:

\`\`\`js
const buf = Buffer.from('hi', 'utf8');  // <Buffer 68 69>
buf.length                    // 2 bytes
buf.toString('base64')        // 'aGk='
buf.toString('hex')           // '6869'
Buffer.from('aGk=', 'base64').toString('utf8')  // 'hi' — round trip
\`\`\`

Line by line: \`Buffer.from(string, encoding)\` encodes characters into bytes; \`toString(encoding)\` decodes bytes back. Base64 and hex are *text representations of bytes* — base64 for transport (JSON, HTTP headers), hex for display (hashes, ids).

### Why byte length ≠ string length

UTF-8 spends 1 byte on ASCII but 2–4 bytes elsewhere:

\`\`\`js
'é'.length                    // 1 character
Buffer.byteLength('é')        // 2 bytes
'🙂'.length                   // 2 (surrogate pair!)
Buffer.byteLength('🙂')       // 4 bytes
\`\`\`

Database column limits, HTTP \`Content-Length\`, and file sizes all count **bytes**. Validating \`name.length <= 50\` and then writing to a 50-**byte** column is a bug that only non-English users hit.

### Common mistakes

- Treating base64 as encryption — it is a *reversible encoding*, security-equivalent to plain text.
- Truncating a string by bytes mid-character, producing the � replacement character.
- Forgetting hex doubles length: 32 bytes of hash = 64 hex characters.
`,
  [
    quiz({
      slug: 'quiz-byte-vs-char',
      prompt: "What are `'café'.length` and `Buffer.byteLength('café', 'utf8')`?",
      options: ['4 and 4', '4 and 5', '5 and 4', '5 and 5'],
      answer: 1,
      explanation:
        'Four characters, but é needs two bytes in UTF-8, so five bytes total. Every "max length" rule must decide which unit it means — UI limits count characters, storage and network limits count bytes.',
    }),
    quiz({
      slug: 'quiz-base64-security',
      prompt: 'A teammate stores API tokens "encoded in base64 for security". What is the security value?',
      options: [
        'Strong — base64 cannot be reversed without knowing the key it was encoded with',
        'None: base64 is a public encoding that anyone can reverse',
        'Moderate — it slows attackers down meaningfully',
        'It depends on the base64 alphabet used',
      ],
      answer: 1,
      explanation:
        'Base64 exists to move bytes through text channels, not to hide them — there is no key, and `Buffer.from(s, "base64")` undoes it instantly. Anything that must be secret needs real cryptography; anything merely transported needs base64. Confusing the two is a recurring audit finding.',
    }),
    quiz({
      slug: 'quiz-hex-length',
      prompt: 'A SHA-256 hash is 32 bytes. How many characters is its hex representation?',
      options: ['32', '44', '64', '256'],
      answer: 2,
      explanation:
        'Hex spends two characters per byte (00–ff), so 32 bytes → 64 characters. (Base64 would be 44.) Knowing the size arithmetic lets you sanity-check values on sight: a "sha256" that is 40 hex chars long is actually SHA-1.',
    }),
    quiz({
      slug: 'quiz-truncate-bytes',
      prompt: 'You must fit a UTF-8 string into 10 bytes. What is wrong with `s.slice(0, 10)`?',
      options: [
        'Nothing — slice counts bytes',
        'slice counts characters, so the result can still be over 10 bytes',
        'slice rounds up to the next character',
        'slice throws on multi-byte strings, so a non-ASCII name crashes the function',
      ],
      answer: 1,
      explanation:
        'slice(0, 10) keeps 10 characters, which can be up to 40 bytes. And cutting the byte array at exactly 10 could land mid-character, producing the � replacement symbol when decoded. Correct byte-truncation walks characters while they still fit — this lesson’s challenge.',
    }),
    outputEx({
      slug: 'output-encodings',
      code: code`
        const buf = Buffer.from('hello', 'utf8');
        console.log(buf.length);
        console.log(buf.toString('base64'));
        console.log(buf.toString('hex'));
        console.log(Buffer.from('aGk=', 'base64').toString('utf8'));
        console.log(Buffer.byteLength('é', 'utf8'));
      `,
      explanation:
        "'hello' is five ASCII characters, so five bytes. The same bytes render as 'aGVsbG8=' in base64 and '68656c6c6f' in hex (two chars per byte — ten chars). Decoding 'aGk=' recovers 'hi'. And é demonstrates the whole lesson: one character, two bytes.",
    }),
    ...variants(
      [
        {
          slug: 'to-base64',
          fn: 'toBase64',
          desc: "encodes a UTF-8 string to base64: `toBase64('hi')` → `'aGk='`",
          cases: [
            { args: ['hi'], expect: 'aGk=' },
            { args: ['hello world'], expect: 'aGVsbG8gd29ybGQ=' },
            { args: [''], expect: '' },
          ],
          starter: "export function toBase64(s) {\n  // Buffer.from, then toString\n}\n",
          sol: "export function toBase64(s) {\n  return Buffer.from(s, 'utf8').toString('base64');\n}",
          nudge: "Strings become bytes first (UTF-8), and the bytes are what base64 encodes.",
          hint: "Buffer.from(s, 'utf8').toString('base64').",
          why: 'Two hops, always: string → bytes (Buffer.from with the SOURCE encoding) → text representation (toString with the TARGET). Being explicit about utf8 documents the contract even though it is the default.',
        },
        {
          slug: 'from-base64',
          fn: 'fromBase64',
          desc: "decodes base64 back to a UTF-8 string: `fromBase64('aGk=')` → `'hi'`",
          cases: [
            { args: ['aGk='], expect: 'hi' },
            { args: ['aGVsbG8gd29ybGQ='], expect: 'hello world' },
            { args: [''], expect: '' },
          ],
          starter: "export function fromBase64(b64) {\n  // your code here\n}\n",
          sol: "export function fromBase64(b64) {\n  return Buffer.from(b64, 'base64').toString('utf8');\n}",
          hint: 'Same two hops with the encodings swapped.',
          hint2: "return Buffer.from(b64, 'base64').toString('utf8');",
          why: 'The mirror image: Buffer.from with base64 parses the text representation into bytes, toString(utf8) decodes bytes into characters. Together with toBase64 this is the round trip that HTTP Basic auth, JWT segments, and data URIs are built on.',
        },
        {
          slug: 'to-hex',
          fn: 'toHex',
          desc: "encodes a UTF-8 string to lowercase hex: `toHex('hi')` → `'6869'`",
          cases: [
            { args: ['hi'], expect: '6869' },
            { args: ['abc'], expect: '616263' },
            { args: [''], expect: '' },
          ],
          starter: "export function toHex(s) {\n  // your code here\n}\n",
          sol: "export function toHex(s) {\n  return Buffer.from(s, 'utf8').toString('hex');\n}",
          hint: "toString('hex').",
          why: "Hex maps each byte to exactly two characters — '68' is the byte 0x68, which is ASCII 'h'. Being fixed-width per byte and plain [0-9a-f] makes hex THE display format for hashes and binary ids, even though it is 33% bulkier than base64.",
        },
        {
          slug: 'from-hex',
          fn: 'fromHex',
          desc: "decodes a hex string back to UTF-8: `fromHex('6869')` → `'hi'`",
          cases: [
            { args: ['6869'], expect: 'hi' },
            { args: ['616263'], expect: 'abc' },
          ],
          starter: "export function fromHex(hex) {\n  // your code here\n}\n",
          sol: "export function fromHex(hex) {\n  return Buffer.from(hex, 'hex').toString('utf8');\n}",
          hint: "Buffer.from(hex, 'hex') parses pairs of hex digits into bytes.",
          why: 'Buffer.from with the hex encoding consumes two characters per byte. Worth knowing: it silently stops at the first invalid pair rather than throwing — one more reason boundary code validates its inputs before decoding.',
        },
        {
          slug: 'byte-len',
          fn: 'byteLen',
          desc: "returns a string's UTF-8 byte count WITHOUT constructing a Buffer (use `Buffer.byteLength`): `byteLen('café')` → `5`",
          cases: [
            { args: ['café'], expect: 5 },
            { args: ['abc'], expect: 3 },
            { args: ['🙂'], expect: 4 },
            { args: [''], expect: 0 },
          ],
          starter: "export function byteLen(s) {\n  // your code here\n}\n",
          sol: "export function byteLen(s) {\n  return Buffer.byteLength(s, 'utf8');\n}",
          hint: 'Buffer.byteLength computes the size without allocating the bytes.',
          hint2: "return Buffer.byteLength(s, 'utf8');",
          why: 'Buffer.byteLength answers "how big WOULD this be" without allocating — the right tool for Content-Length headers and size validation, where you need the number, not the bytes. The emoji case (2 chars, 4 bytes) is the canonical reminder of the char/byte gap.',
        },
        {
          slug: 'char-vs-bytes',
          fn: 'charVsBytes',
          desc: "reports both measures at once: `charVsBytes('café')` → `{ chars: 4, bytes: 5 }`",
          cases: [
            { args: ['café'], expect: { chars: 4, bytes: 5 } },
            { args: ['abc'], expect: { chars: 3, bytes: 3 } },
            { args: ['🙂'], expect: { chars: 2, bytes: 4 } },
          ],
          starter: "export function charVsBytes(s) {\n  // your code here\n}\n",
          sol: "export function charVsBytes(s) {\n  return { chars: s.length, bytes: Buffer.byteLength(s, 'utf8') };\n}",
          hint: '.length for chars (UTF-16 units, really), Buffer.byteLength for bytes.',
          hint2: "return { chars: s.length, bytes: Buffer.byteLength(s, 'utf8') }; (use the field names from the prompt).",
          why: "Honesty corner: `s.length` actually counts UTF-16 code units, which is why 🙂 reports 2 'chars'. Three different answers to \"how long is this string\" (code units, code points, bytes) — knowing which one each API means is the skill.",
        },
        {
          slug: 'utf8-bytes',
          fn: 'utf8Bytes',
          desc: "returns the UTF-8 bytes of a string as an array of numbers: `utf8Bytes('hi')` → `[104, 105]`; `utf8Bytes('é')` → `[195, 169]`",
          cases: [
            { args: ['hi'], expect: [104, 105] },
            { args: ['é'], expect: [195, 169] },
            { args: [''], expect: [] },
          ],
          starter: "export function utf8Bytes(s) {\n  // Buffer is iterable — Array.from it\n}\n",
          sol: "export function utf8Bytes(s) {\n  return Array.from(Buffer.from(s, 'utf8'));\n}",
          hint: 'A Buffer iterates its bytes as numbers 0–255; Array.from collects them.',
          hint2: "return Array.from(Buffer.from(s, 'utf8'));",
          why: 'Seeing é as [195, 169] makes multi-byte encoding concrete: two numbers, both ≥ 128 — the high bit is how UTF-8 marks continuation. Buffers being iterable byte sequences means the whole array toolkit applies to binary data.',
        },
        {
          slug: 'bytes-to-string',
          fn: 'bytesToString',
          desc: "rebuilds a string from an array of UTF-8 byte values: `bytesToString([104, 105])` → `'hi'`; `bytesToString([195, 169])` → `'é'`",
          cases: [
            { args: [[104, 105]], expect: 'hi' },
            { args: [[195, 169]], expect: 'é' },
            { args: [[]], expect: '' },
          ],
          starter: "export function bytesToString(bytes) {\n  // Buffer.from accepts an array of byte values\n}\n",
          sol: "export function bytesToString(bytes) {\n  return Buffer.from(bytes).toString('utf8');\n}",
          hint: 'Buffer.from(arrayOfNumbers), then decode.',
          hint2: "return Buffer.from(bytes).toString('utf8');",
          why: 'Buffer.from(array) treats each number as one byte (values are taken mod 256 — garbage in, garbage out). This is the receive-side of binary protocols: bytes arrive as numbers, and decoding is an explicit, named step rather than something that "just happens".',
        },
        {
          slug: 'is-ascii',
          fn: 'isAscii',
          desc: 'reports whether a string is pure ASCII — true exactly when its UTF-8 byte count equals its character count: `isAscii("abc")` → `true`, `isAscii("café")` → `false`',
          cases: [
            { args: ['abc'], expect: true },
            { args: ['café'], expect: false },
            { args: [''], expect: true },
          ],
          starter: "export function isAscii(s) {\n  // compare the two lengths\n}\n",
          sol: "export function isAscii(s) {\n  return Buffer.byteLength(s, 'utf8') === s.length;\n}",
          hint: 'ASCII is the only range where UTF-8 spends exactly one byte per code unit.',
          hint2: "return Buffer.byteLength(s, 'utf8') === s.length;",
          why: 'A cute equivalence with real uses (fast paths, header validation): UTF-8 encodes exactly the ASCII range in one byte each, so byte count === length is a complete ASCII test. One comparison, no regex, no loop.',
        },
        {
          slug: 'basic-auth',
          fn: 'basicAuthHeader',
          desc: "builds an HTTP Basic auth header value: base64 of `user + ':' + pass`, prefixed with `'Basic '`. `basicAuthHeader('user', 'pass')` → `'Basic dXNlcjpwYXNz'`",
          cases: [
            { args: ['user', 'pass'], expect: 'Basic dXNlcjpwYXNz' },
            { args: ['a', 'b'], expect: 'Basic YTpi' },
            { args: ["user","pass2"], expect: "Basic dXNlcjpwYXNzMg==", label: 'another input' },
          ],
          starter: "export function basicAuthHeader(user, pass) {\n  // your code here\n}\n",
          sol: "export function basicAuthHeader(user, pass) {\n  return 'Basic ' + Buffer.from(user + ':' + pass, 'utf8').toString('base64');\n}",
          hint: "Encode 'user:pass', prepend 'Basic '.",
          hint2: "return 'Basic ' + Buffer.from(user + ':' + pass, 'utf8').toString('base64');",
          why: "A real protocol you can now read: HTTP Basic auth is literally base64('user:pass') — which circles back to the security quiz, because anyone sniffing the header decodes it instantly. That is why Basic auth is only acceptable over HTTPS.",
        },
        {
          slug: 'base64url',
          fn: 'toBase64Url',
          desc: "encodes to base64url, the URL-safe variant used by JWTs: standard base64, then `+` → `-`, `/` → `_`, and trailing `=` padding removed. `toBase64Url('???')` → `'Pz8_'` (standard base64 `'Pz8/'`); `toBase64Url('a')` → `'YQ'` (standard `'YQ=='`)",
          cases: [
            { args: ['???'], expect: 'Pz8_' },
            { args: ['a'], expect: 'YQ' },
            { args: ['hi'], expect: 'aGk' },
          ],
          starter: "export function toBase64Url(s) {\n  // encode, then three replacements\n}\n",
          sol: code`
            export function toBase64Url(s) {
              return Buffer.from(s, 'utf8')
                .toString('base64')
                .replaceAll('+', '-')
                .replaceAll('/', '_')
                .replace(/=+$/, '');
            }
          `,
          hint: "The characters +, /, = all have meanings inside URLs — that is the whole reason this variant exists. (Node also supports 'base64url' directly.)",
          hint2: "Encode with 'base64', then replace + with -, / with _, and strip the trailing = padding.",
          why: "Standard base64 uses +, / and = — all of which collide with URL syntax, so tokens that travel in URLs (JWT segments, password-reset links) use the -_ alphabet with padding dropped. Node's built-in toString('base64url') does the same; building it once shows there is no magic.",
        },
        {
          slug: 'data-uri',
          fn: 'dataUri',
          desc: "builds a data URI: `'data:' + mime + ';base64,' + base64-of-text`. `dataUri('text/plain', 'hi')` → `'data:text/plain;base64,aGk='`",
          cases: [
            { args: ['text/plain', 'hi'], expect: 'data:text/plain;base64,aGk=' },
            { args: ['application/json', '{"id":1}'], expect: 'data:application/json;base64,eyJpZCI6MX0=' },
          ],
          starter: "export function dataUri(mime, text) {\n  // your code here\n}\n",
          sol: "export function dataUri(mime, text) {\n  return 'data:' + mime + ';base64,' + Buffer.from(text, 'utf8').toString('base64');\n}",
          hint: 'Assemble the fixed scheme around the encoded payload.',
          why: 'Data URIs embed whole files into strings — inline images in CSS, generated files offered for download. The format is just scheme + mime + encoded bytes: another protocol that stops being magic the moment you can spell base64.',
        },
        {
          slug: 'concat-bytes',
          fn: 'concatBytes',
          desc: "joins several byte arrays into one string — the receive loop of every socket: convert each array with Buffer.from, join with `Buffer.concat`, decode once at the end. `concatBytes([[104, 101], [108, 108, 111]])` → `'hello'`",
          cases: [
            { args: [[[104, 101], [108, 108, 111]]], expect: 'hello' },
            { args: [[[]]], expect: '' },
            { args: [[[195], [169]]], expect: 'é' },
          ],
          starter: "export function concatBytes(arrays) {\n  // Buffer.concat(arrays.map(...)), THEN toString once\n}\n",
          sol: code`
            export function concatBytes(arrays) {
              return Buffer.concat(arrays.map((a) => Buffer.from(a))).toString('utf8');
            }
          `,
          hint: 'Concat the buffers FIRST, decode once — never decode piece by piece.',
          hint2: "return Buffer.concat(chunks).toString('utf8');",
          why: "The third case is the entire reason for the concat-then-decode order: é's two bytes arrive in SEPARATE chunks, and decoding each chunk alone would produce two � symbols. Network data splits wherever it pleases — accumulate bytes, decode once (or use a streaming decoder). This exact bug ships to production constantly.",
        },
        {
          slug: 'hex-preview',
          fn: 'hexPreview',
          desc: "returns the hex of at most the first `n` bytes of a string — a debugging hexdump-lite: `hexPreview('hello', 2)` → `'6865'`; if the string is shorter, show what exists",
          cases: [
            { args: ['hello', 2], expect: '6865' },
            { args: ['hi', 10], expect: '6869' },
            { args: ['', 4], expect: '' },
          ],
          starter: "export function hexPreview(s, n) {\n  // Buffer.from, subarray(0, n), toString('hex')\n}\n",
          sol: "export function hexPreview(s, n) {\n  return Buffer.from(s, 'utf8').subarray(0, n).toString('hex');\n}",
          hint: 'subarray slices BYTES (and clamps), then hex-encode just that window.',
          hint2: "return Buffer.from(s, 'utf8').subarray(0, n).toString('hex');",
          why: "subarray gives a view of the first n bytes without copying, and clamps like slice does. Previewing the first bytes in hex is how you identify file types (every PNG starts 89 50 4e 47) and debug 'why is this JSON not parsing' (spoiler: a UTF-8 BOM, ef bb bf).",
        },
        {
          slug: 'decoded-length',
          fn: 'decodedLength',
          desc: "returns how many BYTES a base64 string decodes to: `decodedLength('aGk=')` → `2`; `decodedLength('aGVsbG8=')` → `5`. (Decode and measure — or do the length arithmetic)",
          cases: [
            { args: ['aGk='], expect: 2 },
            { args: ['aGVsbG8='], expect: 5 },
            { args: [''], expect: 0 },
          ],
          starter: "export function decodedLength(b64) {\n  // your code here\n}\n",
          sol: "export function decodedLength(b64) {\n  return Buffer.from(b64, 'base64').length;\n}",
          nudge: "Decode the text to bytes and count those; the length of the base64 string itself is not the answer.",
          hint: 'Buffer.from(b64, "base64").length — the buffer IS the decoded bytes.',
          why: 'Useful before accepting uploads sent as base64 in JSON: the decoded payload is ~25% smaller than the base64 text (4 chars per 3 bytes, minus padding), and size limits should apply to the real bytes. The arithmetic version — length/4*3 minus padding — is a nice sanity check on the same answer.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'truncate-bytes-challenge',
      title: 'Challenge: truncateToBytes',
      prompt:
        "Export `truncateToBytes(s, maxBytes)` returning the longest PREFIX of `s` whose UTF-8 encoding is at most `maxBytes` bytes — without ever splitting a multi-byte character. Iterate the string with `for...of` (which walks whole code points, keeping emoji intact), accumulating the byte cost of each character via `Buffer.byteLength(ch)`. Examples: `truncateToBytes('hello', 3)` → `'hel'`; `truncateToBytes('café', 4)` → `'caf'` (é would make 5); `truncateToBytes('abc', 10)` → `'abc'`.",
      difficulty: 3,
      starter: code`
        export function truncateToBytes(s, maxBytes) {
          // walk characters, stop before the budget is exceeded
        }
      `,
      solution: code`
        export function truncateToBytes(s, maxBytes) {
          let used = 0;
          let out = '';
          for (const ch of s) {
            const cost = Buffer.byteLength(ch, 'utf8');
            if (used + cost > maxBytes) break;
            used += cost;
            out += ch;
          }
          return out;
        }
      `,
      tests: [
        { name: 'ascii truncation', code: "assert.equal(typeof mod.truncateToBytes, 'function', 'export truncateToBytes'); assert.equal(mod.truncateToBytes('hello', 3), 'hel');" },
        { name: 'never splits a 2-byte character', code: "assert.equal(mod.truncateToBytes('café', 4), 'caf'); assert.equal(mod.truncateToBytes('café', 5), 'café');" },
        { name: 'never splits an emoji', code: "assert.equal(mod.truncateToBytes('🙂🙂', 5), '🙂'); assert.equal(mod.truncateToBytes('🙂', 3), '');" },
        { name: 'budget larger than string', code: "assert.equal(mod.truncateToBytes('abc', 10), 'abc');" },
        { name: 'result actually fits the budget', code: "const r = mod.truncateToBytes('naïve text', 6); assert.ok(Buffer.byteLength(r, 'utf8') <= 6, 'byte length must be <= 6');" },
      ],
      hints: [
        'for...of iterates CODE POINTS — an emoji arrives as one ch, not two halves.',
        'Check the budget BEFORE appending: if used + cost > maxBytes, stop.',
        'The 🙂 in 3 bytes case must return the empty string — a 4-byte character cannot partially fit.',
      ],
      explanation:
        'This is the correct version of the `slice(0, n)` bug from the quiz: budget in bytes, iterate in characters, and a character either fits whole or is excluded whole. `for...of` is load-bearing — index-based iteration would hand you emoji *halves* (lone surrogates) whose byte length lies. Databases, tweet-length counters, and UDP packet builders all contain exactly this loop, and the ones that do not contain it produce the � you have seen in broken UIs.',
    }),
  ]
);

// ---------- Lesson: events ----------

const eventsLesson = lesson(
  'events',
  'Events and EventEmitter',
  `
## Inversion of control, standard library edition

Node's core pattern is: *things announce, listeners react*. \`EventEmitter\` from \`node:events\` is the machinery behind HTTP servers, streams, and process signals:

\`\`\`js
import { EventEmitter } from 'node:events';

const emitter = new EventEmitter();
emitter.on('order', (order) => console.log('ship', order.id));
emitter.once('order', (order) => console.log('first ever!', order.id));

emitter.emit('order', { id: 1 });   // both listeners fire → returns true
emitter.emit('order', { id: 2 });   // only the .on listener now
emitter.emit('nobody-home');        // no listeners → returns false
\`\`\`

Line by line: \`on\` subscribes for every emission; \`once\` unsubscribes itself after the first. \`emit\` calls the listeners **synchronously, in registration order**, passing its extra arguments through, and returns whether anyone was listening. \`off(name, fn)\` removes a listener — but only if you pass the **same function reference** you registered, which is why handlers you intend to remove must be named, not inline.

### Buses from closures

The same contract can be hand-rolled with a Map of listener arrays — worth doing once to see there is no magic:

\`\`\`js
function createBus() {
  const listeners = new Map();   // name → fn[]
  return {
    on(name, fn) { /* push into the array for name */ },
    emit(name, payload) { /* call each, in order */ },
  };
}
\`\`\`

This lesson builds both: closure buses (full control, no deps) and EventEmitter exercises (the real API you will meet everywhere).

### Common mistakes

- \`emitter.off('x', () => {})\` — a *new* arrow function removes nothing.
- Assuming emit is async. Listeners run before emit returns.
- Listener leaks: subscribing in a loop or per-request without ever unsubscribing.
`,
  [
    quiz({
      slug: 'quiz-once-vs-on',
      prompt: 'After `emitter.once("tick", fn)`, the event "tick" is emitted three times. How many times does `fn` run?',
      options: ['3', '1 — once removes the listener after its first call', '0', 'It throws on the second emit'],
      answer: 1,
      explanation:
        'once is on + automatic removal after the first invocation. It is the tool for one-shot lifecycle moments — first connection, ready signals, one-time initialization — where a manual "did this already run" flag would otherwise creep in.',
    }),
    quiz({
      slug: 'quiz-emit-return',
      prompt: 'What does `emitter.emit("save", data)` return?',
      options: [
        'A promise that resolves when listeners finish',
        'The array of listener return values',
        '`true` if at least one listener existed for "save", else `false`',
        'undefined',
      ],
      answer: 2,
      explanation:
        'emit returns a boolean: was anybody listening? Listener return values are discarded — events are fire-and-notify, not request/response. The boolean is handy for fallback logic ("nobody handled this error event → crash loudly", which is literally what Node does for unhandled "error" events).',
    }),
    quiz({
      slug: 'quiz-off-reference',
      prompt: 'Why does `emitter.off("tick", () => console.log("hi"))` fail to remove the listener added by `emitter.on("tick", () => console.log("hi"))`?',
      options: [
        'off only works on once-listeners',
        'The two arrows are different functions; off matches by reference',
        'off requires the listener index in the array, not the function that was registered',
        'It does remove it',
      ],
      answer: 1,
      explanation:
        'Two identical-looking arrows are two distinct objects; off compares with ===. The practical rule: any listener you ever intend to remove must be stored in a variable (or named), and that same reference passed to off. This is the #1 cause of "I unsubscribed but it still fires".',
    }),
    quiz({
      slug: 'quiz-emit-sync',
      prompt: 'In `emitter.on("x", () => log.push("listener")); emitter.emit("x"); log.push("after");` — what order does `log` end up in?',
      options: [
        "['after', 'listener'] — listeners run on the next tick",
        "['listener', 'after'] — emit invokes listeners synchronously before returning",
        'Unpredictable',
        "['after'] only — emit queues but never runs listeners without await",
      ],
      answer: 1,
      explanation:
        'emit is a plain synchronous loop over the listener array — by the time it returns, every listener has already run. This surprises people expecting queued delivery; if you want async decoupling you must schedule it yourself (setImmediate, queueMicrotask) inside the listener.',
    }),
    outputEx({
      slug: 'output-emitter',
      code: code`
        import { EventEmitter } from 'node:events';

        const emitter = new EventEmitter();
        emitter.on('job', (name) => console.log('run ' + name));
        emitter.once('job', (name) => console.log('FIRST ' + name));

        console.log(emitter.emit('job', 'alpha'));
        console.log(emitter.emit('job', 'beta'));
        console.log(emitter.emit('ghost'));
      `,
      difficulty: 2,
      hints: ['Listeners fire in registration order; once self-removes; emit returns a boolean.'],
      explanation:
        "First emit: both listeners fire in registration order (run alpha, FIRST alpha) and emit returns true. Second emit: the once listener is gone, so only 'run beta', then true. The ghost event has no listeners: emit returns false and prints nothing else.",
    }),
    codeEx({
      slug: 'create-bus',
      title: 'createBus',
      prompt:
        'Export `createBus()` — a minimal event bus built from a closure (no node:events): `on(name, fn)` registers a listener; `emit(name, payload)` calls every listener registered for that name, in registration order, passing the payload, and returns `true` if there was at least one listener, else `false`.',
      difficulty: 2,
      starter: code`
        export function createBus() {
          // a Map (or plain object) of name → array of listeners
          return {
            on(name, fn) { /* your code */ },
            emit(name, payload) { /* your code */ },
          };
        }
      `,
      solution: code`
        export function createBus() {
          const listeners = new Map();
          return {
            on(name, fn) {
              if (!listeners.has(name)) listeners.set(name, []);
              listeners.get(name).push(fn);
            },
            emit(name, payload) {
              const fns = listeners.get(name);
              if (!fns || fns.length === 0) return false;
              for (const fn of fns) {
                fn(payload);
              }
              return true;
            },
          };
        }
      `,
      tests: [
        { name: 'listener receives the payload', code: "assert.equal(typeof mod.createBus, 'function', 'export createBus'); const bus = mod.createBus(); let got = null; bus.on('x', (v) => { got = v; }); bus.emit('x', 42); assert.equal(got, 42);" },
        { name: 'multiple listeners fire in order', code: "const bus = mod.createBus(); const log = []; bus.on('x', () => log.push('a')); bus.on('x', () => log.push('b')); bus.emit('x'); assert.deepStrictEqual(log, ['a', 'b']);" },
        { name: 'emit returns whether anyone listened', code: "const bus = mod.createBus(); assert.equal(bus.emit('ghost'), false); bus.on('ghost', () => {}); assert.equal(bus.emit('ghost'), true);" },
        { name: 'names are independent', code: "const bus = mod.createBus(); const log = []; bus.on('a', () => log.push('a')); bus.on('b', () => log.push('b')); bus.emit('a'); assert.deepStrictEqual(log, ['a']);" },
        { name: 'buses are independent instances', code: "const b1 = mod.createBus(); const b2 = mod.createBus(); b1.on('x', () => {}); assert.equal(b2.emit('x'), false);" },
      ],
      hints: [
        'Map of name → array; create the array lazily on first subscription.',
        'emit: look up the array, call each fn with the payload, return the existence boolean.',
      ],
      explanation:
        'Twenty lines reproduce the core EventEmitter contract: lazy listener arrays (the registry pattern from the TS course), in-order synchronous dispatch, and the had-listeners boolean. Every pub/sub system — DOM events, Redux subscriptions, message queues — is this structure with more features bolted on.',
    }),
    codeEx({
      slug: 'bus-with-off',
      title: 'createBusWithOff',
      prompt:
        'Export `createBusWithOff()` — the bus plus unsubscription, both ways: `on(name, fn)` RETURNS an unsubscribe function (calling it removes that listener), and `off(name, fn)` removes by reference. Removing a listener that is not registered is a safe no-op. `emit(name, payload)` as before (returns the had-listeners boolean).',
      difficulty: 2,
      starter: code`
        export function createBusWithOff() {
          // on returns () => off(name, fn)
        }
      `,
      solution: code`
        export function createBusWithOff() {
          const listeners = new Map();
          function off(name, fn) {
            const fns = listeners.get(name);
            if (!fns) return;
            const i = fns.indexOf(fn);
            if (i !== -1) fns.splice(i, 1);
          }
          return {
            on(name, fn) {
              if (!listeners.has(name)) listeners.set(name, []);
              listeners.get(name).push(fn);
              return () => off(name, fn);
            },
            off,
            emit(name, payload) {
              const fns = listeners.get(name);
              if (!fns || fns.length === 0) return false;
              for (const fn of [...fns]) {
                fn(payload);
              }
              return true;
            },
          };
        }
      `,
      tests: [
        { name: 'off removes by reference', code: "assert.equal(typeof mod.createBusWithOff, 'function', 'export createBusWithOff'); const bus = mod.createBusWithOff(); const log = []; const fn = () => log.push('x'); bus.on('e', fn); bus.off('e', fn); bus.emit('e'); assert.deepStrictEqual(log, []);" },
        { name: 'on returns a working unsubscribe', code: "const bus = mod.createBusWithOff(); const log = []; const unsub = bus.on('e', () => log.push('x')); unsub(); bus.emit('e'); assert.deepStrictEqual(log, []);" },
        { name: 'only the removed listener stops', code: "const bus = mod.createBusWithOff(); const log = []; const a = () => log.push('a'); bus.on('e', a); bus.on('e', () => log.push('b')); bus.off('e', a); bus.emit('e'); assert.deepStrictEqual(log, ['b']);" },
        { name: 'off of an unknown listener is a no-op', code: "const bus = mod.createBusWithOff(); bus.off('e', () => {}); assert.equal(bus.emit('e'), false);" },
        { name: 'unsubscribing inside a listener does not skip the next one', code: "const bus = mod.createBusWithOff(); const log = []; const unsub = bus.on('e', () => { log.push('a'); unsub(); }); bus.on('e', () => log.push('b')); bus.emit('e'); assert.deepStrictEqual(log, ['a', 'b']);" },
      ],
      hints: [
        'Store the same fn reference you registered; indexOf + splice removes it.',
        'Returning () => off(name, fn) from on is the subscription-handle pattern (React useEffect cleanups work this way).',
        'Iterate a COPY of the listener array in emit — a listener that unsubscribes mid-emit must not shift its neighbors out of the loop.',
      ],
      explanation:
        'Two lessons in one. First, the unsubscribe-handle pattern: `on` returns the cleanup closure, so callers never need to keep the name/fn pair around — this is exactly what useEffect cleanup and store.subscribe return. Second, the subtle one: emit iterates `[...fns]`, a snapshot, because a listener that removes itself during dispatch would otherwise splice the array out from under the live loop and silently skip the next listener. Mutating-while-iterating is a bug class worth recognizing on sight.',
    }),
    codeEx({
      slug: 'once-bus',
      title: 'createOnceBus',
      prompt:
        'Export `createOnceBus()` with `on(name, fn)`, `once(name, fn)` (the listener runs for the FIRST matching emit only, then is removed automatically), and `emit(name, payload)` (had-listeners boolean). once-listeners count as listeners while registered.',
      difficulty: 2,
      starter: code`
        export function createOnceBus() {
          // wrap the once-fn so it removes itself after running
        }
      `,
      solution: code`
        export function createOnceBus() {
          const listeners = new Map();
          function add(name, fn) {
            if (!listeners.has(name)) listeners.set(name, []);
            listeners.get(name).push(fn);
          }
          function remove(name, fn) {
            const fns = listeners.get(name);
            if (!fns) return;
            const i = fns.indexOf(fn);
            if (i !== -1) fns.splice(i, 1);
          }
          return {
            on(name, fn) {
              add(name, fn);
            },
            once(name, fn) {
              const wrapper = (payload) => {
                remove(name, wrapper);
                fn(payload);
              };
              add(name, wrapper);
            },
            emit(name, payload) {
              const fns = listeners.get(name);
              if (!fns || fns.length === 0) return false;
              for (const fn of [...fns]) {
                fn(payload);
              }
              return true;
            },
          };
        }
      `,
      tests: [
        { name: 'once fires exactly once', code: "assert.equal(typeof mod.createOnceBus, 'function', 'export createOnceBus'); const bus = mod.createOnceBus(); let n = 0; bus.once('e', () => n++); bus.emit('e'); bus.emit('e'); bus.emit('e'); assert.equal(n, 1);" },
        { name: 'once receives the payload', code: "const bus = mod.createOnceBus(); let got = null; bus.once('e', (v) => { got = v; }); bus.emit('e', 'data'); assert.equal(got, 'data');" },
        { name: 'on keeps firing alongside once', code: "const bus = mod.createOnceBus(); const log = []; bus.on('e', () => log.push('on')); bus.once('e', () => log.push('once')); bus.emit('e'); bus.emit('e'); assert.deepStrictEqual(log, ['on', 'once', 'on']);" },
        { name: 'emit still reports listeners correctly', code: "const bus = mod.createOnceBus(); bus.once('e', () => {}); assert.equal(bus.emit('e'), true); assert.equal(bus.emit('e'), false);" },
      ],
      hints: [
        'once = on with a wrapper function that first removes ITSELF, then calls the real fn.',
        'The wrapper must be what you register AND what you remove — the original fn was never in the list.',
      ],
      explanation:
        'The wrapper trick is how the real EventEmitter implements once: register a self-removing decoy that delegates to the user’s fn. Removing BEFORE calling matters — if the fn itself emits the same event recursively, remove-after-call would run the wrapper twice. Wrapping a function to intercept its invocation is a general technique you will reuse for memoize, debounce, and spies in tests.',
    }),
    codeEx({
      slug: 'any-bus',
      title: 'createAnyBus',
      prompt:
        "Export `createAnyBus()` with `on(name, fn)`, `onAny(fn)` — a wildcard listener invoked for EVERY emit as `fn(name, payload)` — and `emit(name, payload)`. Named listeners for the emitted event run first (in order), then any-listeners (in order). emit returns `true` if ANY listener (named or wildcard) ran.",
      difficulty: 2,
      starter: code`
        export function createAnyBus() {
          // a listeners Map plus a separate anyListeners array
        }
      `,
      solution: code`
        export function createAnyBus() {
          const listeners = new Map();
          const anyListeners = [];
          return {
            on(name, fn) {
              if (!listeners.has(name)) listeners.set(name, []);
              listeners.get(name).push(fn);
            },
            onAny(fn) {
              anyListeners.push(fn);
            },
            emit(name, payload) {
              const fns = listeners.get(name) ?? [];
              for (const fn of fns) {
                fn(payload);
              }
              for (const fn of anyListeners) {
                fn(name, payload);
              }
              return fns.length > 0 || anyListeners.length > 0;
            },
          };
        }
      `,
      tests: [
        { name: 'onAny sees every event with its name', code: "assert.equal(typeof mod.createAnyBus, 'function', 'export createAnyBus'); const bus = mod.createAnyBus(); const log = []; bus.onAny((name, payload) => log.push(name + ':' + payload)); bus.emit('a', 1); bus.emit('b', 2); assert.deepStrictEqual(log, ['a:1', 'b:2']);" },
        { name: 'named listeners run before any-listeners', code: "const bus = mod.createAnyBus(); const log = []; bus.onAny(() => log.push('any')); bus.on('e', () => log.push('named')); bus.emit('e'); assert.deepStrictEqual(log, ['named', 'any']);" },
        { name: 'wildcard alone makes emit return true', code: "const bus = mod.createAnyBus(); bus.onAny(() => {}); assert.equal(bus.emit('anything'), true);" },
        { name: 'no listeners at all → false', code: "const bus = mod.createAnyBus(); assert.equal(bus.emit('x'), false);" },
      ],
      hints: [
        'Wildcard listeners live OUTSIDE the name map — a plain array.',
        'Any-listeners get an extra first argument: the event name (they need it, named listeners already know it).',
      ],
      explanation:
        "The wildcard channel is what logging, debugging, and metrics hang off — one onAny replaces subscribing to every event you can think of (and the ones you can't). The signature difference is principled: a named listener knows its event; a wildcard listener must be TOLD, hence `fn(name, payload)`. Node's EventEmitter famously lacks onAny — which is why wrappers like this get written in real codebases.",
    }),
    codeEx({
      slug: 'event-log-bus',
      title: 'createEventLog',
      prompt:
        "Export `createEventLog()` — a bus that also records history: `on(name, fn)` and `emit(name, payload)` as usual, plus `history()` returning an array of `{ name, payload }` for every emit (in order, whether or not anyone was listening), and `replay(fn)` which calls `fn(name, payload)` for each recorded emit, in order.",
      difficulty: 2,
      starter: code`
        export function createEventLog() {
          // record every emit before (or after) dispatching
        }
      `,
      solution: code`
        export function createEventLog() {
          const listeners = new Map();
          const log = [];
          return {
            on(name, fn) {
              if (!listeners.has(name)) listeners.set(name, []);
              listeners.get(name).push(fn);
            },
            emit(name, payload) {
              log.push({ name, payload });
              const fns = listeners.get(name) ?? [];
              for (const fn of fns) {
                fn(payload);
              }
              return fns.length > 0;
            },
            history() {
              return log.map((entry) => ({ name: entry.name, payload: entry.payload }));
            },
            replay(fn) {
              for (const entry of log) {
                fn(entry.name, entry.payload);
              }
            },
          };
        }
      `,
      tests: [
        { name: 'history records every emit in order', code: "assert.equal(typeof mod.createEventLog, 'function', 'export createEventLog'); const bus = mod.createEventLog(); bus.emit('a', 1); bus.emit('b', 2); assert.deepStrictEqual(bus.history(), [{ name: 'a', payload: 1 }, { name: 'b', payload: 2 }]);" },
        { name: 'records even with no listeners', code: "const bus = mod.createEventLog(); bus.emit('ghost', null); assert.equal(bus.history().length, 1);" },
        { name: 'replay re-delivers the sequence', code: "const bus = mod.createEventLog(); bus.emit('a', 1); bus.emit('b', 2); const log = []; bus.replay((name, payload) => log.push(name + payload)); assert.deepStrictEqual(log, ['a1', 'b2']);" },
        { name: 'history returns copies — mutating it does not corrupt the log', code: "const bus = mod.createEventLog(); bus.emit('a', 1); const h = bus.history(); h.pop(); h.push({ name: 'fake', payload: 0 }); assert.deepStrictEqual(bus.history(), [{ name: 'a', payload: 1 }]);" },
      ],
      hints: [
        'Push { name, payload } into the log inside emit, before dispatching.',
        'history() must return fresh objects/array — hand out copies, never the internal log.',
      ],
      explanation:
        'Recording before dispatch means the log is the truth even for events nobody consumed — which is what makes replay possible: a late subscriber can catch up on everything it missed. That is the seed of event sourcing and of how test frameworks assert "these events were emitted". The copy-on-read in history() protects the invariant the last test attacks: handing out your internal array is handing out a corruption vector.',
    }),
    ...variants(
      [
        {
          slug: 'collect-payloads',
          fn: 'collectPayloads',
          desc: "uses a real `EventEmitter` (import it from `'node:events'`): create one, register a listener for `eventName` that collects payloads into an array, then emit every `[name, payload]` pair from `events` in order, and return the collected array. `collectPayloads('hit', [['hit', 1], ['miss', 2], ['hit', 3]])` → `[1, 3]`",
          cases: [
            { args: ['hit', [['hit', 1], ['miss', 2], ['hit', 3]]], expect: [1, 3] },
            { args: ['x', []], expect: [] },
            { args: ['a', [['b', 1]]], expect: [] },
          ],
          starter: code`
            import { EventEmitter } from 'node:events';

            export function collectPayloads(eventName, events) {
              // new EventEmitter, on(eventName, ...), then emit the list
            }
          `,
          sol: code`
            import { EventEmitter } from 'node:events';

            export function collectPayloads(eventName, events) {
              const emitter = new EventEmitter();
              const collected = [];
              emitter.on(eventName, (payload) => collected.push(payload));
              for (const [name, payload] of events) {
                emitter.emit(name, payload);
              }
              return collected;
            }
          `,
          hint: 'Because emit is synchronous, the array is complete by the time you return it.',
          hint2: "const out = []; emitter.on(name, (p) => out.push(p)); for (const p of payloads) emitter.emit(name, p); return out;",
          why: 'This only works because emit dispatches synchronously — every listener call has already happened when the loop ends, so returning `collected` is safe. The emitter filters by event name for you; the "miss" payloads never reach the listener.',
        },
        {
          slug: 'first-payload',
          fn: 'firstPayload',
          desc: "uses `emitter.once` to capture only the FIRST payload emitted under `eventName` (later ones ignored); return it, or `null` if that event never fired. `firstPayload('go', [['go', 'a'], ['go', 'b']])` → `'a'`",
          cases: [
            { args: ['go', [['go', 'a'], ['go', 'b']]], expect: 'a' },
            { args: ['go', [['stop', 'a']]], expect: null },
            { args: ['go', []], expect: null },
          ],
          starter: code`
            import { EventEmitter } from 'node:events';

            export function firstPayload(eventName, events) {
              // once, not on
            }
          `,
          sol: code`
            import { EventEmitter } from 'node:events';

            export function firstPayload(eventName, events) {
              const emitter = new EventEmitter();
              let first = null;
              emitter.once(eventName, (payload) => {
                first = payload;
              });
              for (const [name, payload] of events) {
                emitter.emit(name, payload);
              }
              return first;
            }
          `,
          hint: 'once self-removes — the second "go" finds no listener.',
          hint2: "let first; emitter.once('go', (p) => { first = p; }); emit everything, then return first.",
          why: 'With `on`, the closure variable would be overwritten to "b"; `once` makes first-wins automatic by unsubscribing after one call. Choosing on vs once IS the design decision — a manual boolean flag inside an on-listener is the smell that once exists to remove.',
        },
        {
          slug: 'had-listeners',
          fn: 'hadListeners',
          desc: "registers a no-op listener for each name in `registered`, then returns the array of booleans that `emit` yields for each name in `toEmit` — exercising emit's return value. `hadListeners(['a'], ['a', 'b'])` → `[true, false]`",
          cases: [
            { args: [['a'], ['a', 'b']], expect: [true, false] },
            { args: [[], ['x']], expect: [false] },
            { args: [['a', 'b'], ['b', 'b']], expect: [true, true] },
          ],
          starter: code`
            import { EventEmitter } from 'node:events';

            export function hadListeners(registered, toEmit) {
              // collect what each emit(...) returns
            }
          `,
          sol: code`
            import { EventEmitter } from 'node:events';

            export function hadListeners(registered, toEmit) {
              const emitter = new EventEmitter();
              for (const name of registered) {
                emitter.on(name, () => {});
              }
              return toEmit.map((name) => emitter.emit(name));
            }
          `,
          nudge: "emit itself returns whether anyone was listening; collect that value per event name.",
          hint: 'map over toEmit, returning emitter.emit(name) directly.',
          why: 'emit’s boolean is easy to forget and occasionally crucial: Node itself uses it — an "error" event with NO listeners crashes the process, which is detected exactly this way. Mapping emit calls to their returns turns that invisible contract into visible data.',
        },
        {
          slug: 'listener-order',
          fn: 'listenerOrder',
          desc: "registers one listener per label in `labels` (each appends its label to a log when called), emits the event once, and returns the log — demonstrating that listeners run in REGISTRATION order. `listenerOrder(['c', 'a', 'b'])` → `['c', 'a', 'b']`",
          cases: [
            { args: [['c', 'a', 'b']], expect: ['c', 'a', 'b'] },
            { args: [['solo']], expect: ['solo'] },
            { args: [[]], expect: [] },
          ],
          starter: code`
            import { EventEmitter } from 'node:events';

            export function listenerOrder(labels) {
              // one on(...) per label, one emit, return the log
            }
          `,
          sol: code`
            import { EventEmitter } from 'node:events';

            export function listenerOrder(labels) {
              const emitter = new EventEmitter();
              const log = [];
              for (const label of labels) {
                emitter.on('run', () => log.push(label));
              }
              emitter.emit('run');
              return log;
            }
          `,
          nudge: "Listeners run in the order they were added, each with its own label.",
          hint: 'Each arrow function closes over ITS label — a fresh closure per loop iteration.',
          why: 'Registration order is a real guarantee (documented, relied upon), not an implementation accident — middleware-style listener chains depend on it. The closure detail matters too: `for...of` with a per-iteration binding gives each listener its own label; a `var` loop in old code would have given them all the last one.',
        },
        {
          slug: 'remove-one',
          fn: 'removeOne',
          desc: "registers a listener per label (each appends its label on the event), then removes ONLY the listener whose label equals `removeLabel` using `emitter.off` — keep the function references! — then emits once and returns the log. `removeOne(['a', 'b', 'c'], 'b')` → `['a', 'c']`",
          cases: [
            { args: [['a', 'b', 'c'], 'b'], expect: ['a', 'c'] },
            { args: [['a'], 'a'], expect: [] },
            { args: [['a', 'b'], 'zzz'], expect: ['a', 'b'] },
          ],
          starter: code`
            import { EventEmitter } from 'node:events';

            export function removeOne(labels, removeLabel) {
              // keep each listener function in a Map so off() gets the SAME reference
            }
          `,
          sol: code`
            import { EventEmitter } from 'node:events';

            export function removeOne(labels, removeLabel) {
              const emitter = new EventEmitter();
              const log = [];
              const fns = new Map();
              for (const label of labels) {
                const fn = () => log.push(label);
                fns.set(label, fn);
                emitter.on('run', fn);
              }
              if (fns.has(removeLabel)) {
                emitter.off('run', fns.get(removeLabel));
              }
              emitter.emit('run');
              return log;
            }
          `,
          nudge: "off only removes the exact function object that on received.",
          hint: 'Store label → fn in a Map at registration time; off needs that exact reference later.',
          why: 'This drill forces the reference-identity lesson into your fingers: to remove a listener later you must PLAN for it at registration time by keeping the reference. The Map of label → fn is the bookkeeping every real unsubscribe system (or the returned-handle pattern from createBusWithOff) exists to hide.',
        },
        {
          slug: 'listener-counts',
          fn: 'listenerCounts',
          desc: "registers a no-op listener for every name in `registered` (names may repeat — each occurrence adds one listener), then returns `emitter.listenerCount(name)` for each name in `queries`. `listenerCounts(['a', 'a', 'b'], ['a', 'b', 'c'])` → `[2, 1, 0]`",
          cases: [
            { args: [['a', 'a', 'b'], ['a', 'b', 'c']], expect: [2, 1, 0] },
            { args: [[], ['x']], expect: [0] },
          ],
          starter: code`
            import { EventEmitter } from 'node:events';

            export function listenerCounts(registered, queries) {
              // register, then map queries through emitter.listenerCount
            }
          `,
          sol: code`
            import { EventEmitter } from 'node:events';

            export function listenerCounts(registered, queries) {
              const emitter = new EventEmitter();
              for (const name of registered) {
                emitter.on(name, () => {});
              }
              return queries.map((name) => emitter.listenerCount(name));
            }
          `,
          hint: 'emitter.listenerCount(name) is a direct API — no bookkeeping of your own.',
          why: 'listenerCount is the introspection tool behind leak detection: Node warns at 11 listeners on one event (MaxListenersExceededWarning) precisely because a count that grows without bound usually means someone subscribes per-request and never unsubscribes. Now you know the API the warning is built on.',
        },
        {
          slug: 'relay-events',
          fn: 'relayEvents',
          desc: "builds TWO emitters, upstream and downstream: upstream's `data` listener re-emits each payload on downstream as `relayed`; a downstream listener collects those payloads. Emit each value from `values` as `data` on upstream and return what downstream collected. `relayEvents([1, 2])` → `[1, 2]`",
          cases: [
            { args: [[1, 2]], expect: [1, 2] },
            { args: [[]], expect: [] },
            { args: [['x']], expect: ['x'] },
          ],
          starter: code`
            import { EventEmitter } from 'node:events';

            export function relayEvents(values) {
              // upstream.on('data', ...) → downstream.emit('relayed', ...)
            }
          `,
          sol: code`
            import { EventEmitter } from 'node:events';

            export function relayEvents(values) {
              const upstream = new EventEmitter();
              const downstream = new EventEmitter();
              const collected = [];
              downstream.on('relayed', (payload) => collected.push(payload));
              upstream.on('data', (payload) => downstream.emit('relayed', payload));
              for (const value of values) {
                upstream.emit('data', value);
              }
              return collected;
            }
          `,
          nudge: "The relay listens on the source and re-emits on the target with the same payload.",
          hint: 'Wire downstream’s listener BEFORE the relay starts emitting into it.',
          why: 'Forwarding events between emitters is how layers decouple: the upstream module knows nothing about downstream subscribers. The wiring order is the trap the hint flags — because emit is synchronous, a relay emitting before downstream has listeners would drop events silently (emit just returns false). Subscribe first, then open the tap.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'typed-bus-challenge',
      title: 'Challenge: createFullBus',
      prompt: code`
        Export \`createFullBus()\` combining everything from this lesson:
        - \`on(name, fn)\` → returns an unsubscribe function
        - \`once(name, fn)\` → self-removing listener, also returns an unsubscribe function
        - \`onAny(fn)\` → wildcard listener called as \`fn(name, payload)\`, returns an unsubscribe function
        - \`emit(name, payload)\` → calls named listeners (registration order), then any-listeners, and returns the TOTAL number of listener functions invoked
        - \`listenerCount(name)\` → how many named listeners are currently registered for \`name\` (wildcards not counted)
        Mid-emit unsubscription must not skip other listeners (iterate snapshots).
      `,
      difficulty: 3,
      starter: code`
        export function createFullBus() {
          // combine: Map of named listeners, wildcard array, once-wrappers, snapshot iteration
        }
      `,
      solution: code`
        export function createFullBus() {
          const listeners = new Map();
          const anyListeners = [];

          function removeNamed(name, fn) {
            const fns = listeners.get(name);
            if (!fns) return;
            const i = fns.indexOf(fn);
            if (i !== -1) fns.splice(i, 1);
          }

          function addNamed(name, fn) {
            if (!listeners.has(name)) listeners.set(name, []);
            listeners.get(name).push(fn);
            return () => removeNamed(name, fn);
          }

          return {
            on(name, fn) {
              return addNamed(name, fn);
            },
            once(name, fn) {
              const wrapper = (payload) => {
                removeNamed(name, wrapper);
                fn(payload);
              };
              return addNamed(name, wrapper);
            },
            onAny(fn) {
              anyListeners.push(fn);
              return () => {
                const i = anyListeners.indexOf(fn);
                if (i !== -1) anyListeners.splice(i, 1);
              };
            },
            emit(name, payload) {
              let invoked = 0;
              const named = [...(listeners.get(name) ?? [])];
              for (const fn of named) {
                fn(payload);
                invoked++;
              }
              for (const fn of [...anyListeners]) {
                fn(name, payload);
                invoked++;
              }
              return invoked;
            },
            listenerCount(name) {
              return (listeners.get(name) ?? []).length;
            },
          };
        }
      `,
      tests: [
        { name: 'emit returns the invocation count', code: "assert.equal(typeof mod.createFullBus, 'function', 'export createFullBus'); const bus = mod.createFullBus(); bus.on('e', () => {}); bus.on('e', () => {}); bus.onAny(() => {}); assert.equal(bus.emit('e'), 3); assert.equal(bus.emit('other'), 1);" },
        { name: 'once works and updates listenerCount', code: "const bus = mod.createFullBus(); bus.once('e', () => {}); assert.equal(bus.listenerCount('e'), 1); bus.emit('e'); assert.equal(bus.listenerCount('e'), 0);" },
        { name: 'named run before wildcard with correct args', code: "const bus = mod.createFullBus(); const log = []; bus.onAny((name, p) => log.push('any:' + name + ':' + p)); bus.on('e', (p) => log.push('on:' + p)); bus.emit('e', 7); assert.deepStrictEqual(log, ['on:7', 'any:e:7']);" },
        { name: 'all three registrations return unsubscribers', code: "const bus = mod.createFullBus(); const u1 = bus.on('e', () => {}); const u2 = bus.once('e', () => {}); const u3 = bus.onAny(() => {}); u1(); u2(); u3(); assert.equal(bus.emit('e'), 0);" },
        { name: 'unsubscribing the once before it fires', code: "const bus = mod.createFullBus(); let ran = false; const unsub = bus.once('e', () => { ran = true; }); unsub(); bus.emit('e'); assert.equal(ran, false); assert.equal(bus.listenerCount('e'), 0);" },
        { name: 'self-unsubscription mid-emit does not skip others', code: "const bus = mod.createFullBus(); const log = []; const unsub = bus.on('e', () => { log.push('a'); unsub(); }); bus.on('e', () => log.push('b')); bus.emit('e'); assert.deepStrictEqual(log, ['a', 'b']);" },
      ],
      hints: [
        'Build on createBusWithOff; once is the wrapper trick; onAny is a parallel array.',
        'once must return an unsubscriber for the WRAPPER (the original fn was never registered).',
        'Count invocations across both listener groups; snapshot both arrays before iterating.',
      ],
      explanation:
        'Every piece was built separately in this lesson; the challenge is making them coexist. The traps are at the seams: the once-unsubscriber must target the wrapper (not the user’s fn), listenerCount must reflect that once-wrappers disappear after firing, and emit must snapshot BOTH arrays so mid-dispatch unsubscription cannot skip listeners. Returning the invocation count instead of a boolean is a strict generalization — `count > 0` recovers the EventEmitter contract. This bus is feature-comparable to the pub/sub cores inside real frameworks; the difference from here is mostly error handling and performance.',
    }),
  ]
);

export default module_('runtime', 'The Runtime', [
  processEnvLesson,
  pathsUrlsLesson,
  buffersLesson,
  eventsLesson,
]);
