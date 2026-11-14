// Wave 15 round 2 (c07r, rv-reinforce-a 3.11): environment config across client and server. VITE_* variables are
// inlined into the public bundle at build time; secrets stay in the server's environment, read once at start-up.
import { lesson, codeEx, quiz, outputEx, writtenEx, retrieve, code } from '../_lib.mjs';

const FREEZE = 'const freeze = (v) => { if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };\n';

const clientEnv = codeEx({
  slug: 'client-env',
  title: 'Guard what reaches the browser bundle',
  tier: 'core',
  skills: ['configuration', 'security'],
  prompt: code`
    A build script decides which variables the React bundle may see. Export \`clientEnv(env)\`:

    - Return a **new** object holding only the keys that start with \`VITE_\` (exact case), values unchanged. Do not change \`env\`.
    - Throw an \`Error\` when any \`VITE_\` key looks secret: its name contains \`SECRET\`, \`PASSWORD\`, \`PRIVATE\` or \`TOKEN\` (any case), or its value starts with \`sk_live_\` or \`sk_test_\`. The message lists every offending key in the order the keys appear, for example
      \`secret-looking client variables: VITE_API_TOKEN, VITE_STRIPE_KEY\`.
    - Keys without the prefix are server-only and are never checked or copied.
  `,
  starter: code`
    export function clientEnv(env) {
      // your code here
    }
  `,
  solution: code`
    const SECRET_NAME = /SECRET|PASSWORD|PRIVATE|TOKEN/i;
    const SECRET_VALUE = /^sk_(live|test)_/;

    export function clientEnv(env) {
      const out = {};
      const bad = [];
      for (const [key, value] of Object.entries(env)) {
        if (!key.startsWith('VITE_')) continue;
        if (SECRET_NAME.test(key) || SECRET_VALUE.test(String(value))) bad.push(key);
        out[key] = value;
      }
      if (bad.length > 0) throw new Error('secret-looking client variables: ' + bad.join(', '));
      return out;
    }
  `,
  tests: [
    {
      name: 'keeps only VITE_ keys and leaves env untouched',
      code: FREEZE +
        "assert.equal(typeof mod.clientEnv, 'function', 'export clientEnv');\n" +
        "const env = freeze({ VITE_API_URL: '/api', DATABASE_URL: 'postgres://app:pw@db/app', VITE_FLAG_BETA: 'false', PORT: '3000', SESSION_SECRET: 'x'.repeat(40) });\n" +
        "const out = mod.clientEnv(env);\n" +
        "assert.deepStrictEqual(out, { VITE_API_URL: '/api', VITE_FLAG_BETA: 'false' });\n" +
        "assert.notStrictEqual(out, env, 'return a new object');",
    },
    {
      name: 'names every secret-looking VITE_ key, in order',
      code: code`
        assert.throws(
          () => mod.clientEnv({ VITE_API_TOKEN: 'abc', VITE_OK: '1', SESSION_SECRET: 'server-only', VITE_STRIPE_KEY: 'sk_live_51abc' }),
          (err) => err instanceof Error && err.message === 'secret-looking client variables: VITE_API_TOKEN, VITE_STRIPE_KEY',
        );
        assert.throws(() => mod.clientEnv({ VITE_db_password: 'pw' }), /VITE_db_password/, 'the name check ignores case');
        assert.throws(() => mod.clientEnv({ VITE_PRIVATE_KEY: '-----BEGIN' }), /VITE_PRIVATE_KEY/);
        assert.throws(() => mod.clientEnv({ VITE_JWT_SECRET: 's' }), /VITE_JWT_SECRET/);
        assert.throws(() => mod.clientEnv({ VITE_PAYMENTS: 'sk_test_123' }), /VITE_PAYMENTS/, 'a secret key value is caught whatever the name');
      `,
    },
    {
      name: 'public keys pass, the prefix is exact, and an empty env gives {}',
      code: code`
        assert.deepStrictEqual(mod.clientEnv({ VITE_STRIPE_PUBLISHABLE_KEY: 'pk_live_123', VITE_SENTRY_DSN: 'https://k@o1.ingest.example/2' }), { VITE_STRIPE_PUBLISHABLE_KEY: 'pk_live_123', VITE_SENTRY_DSN: 'https://k@o1.ingest.example/2' });
        assert.deepStrictEqual(mod.clientEnv({ MY_VITE_URL: '/x', vite_url: '/y', VITE: 'z' }), {});
        assert.deepStrictEqual(mod.clientEnv({}), {});
        assert.deepStrictEqual(mod.clientEnv({ ADMIN_TOKEN: 'sk_live_server', VITE_MODE: 'staging' }), { VITE_MODE: 'staging' }, 'server-only keys are never checked');
      `,
    },
  ],
  hints: [
    'Loop over `Object.entries(env)` and skip every key that does not start with `VITE_`.',
    'Collect offending keys in an array while you copy, and throw once after the loop so the message names all of them.',
    'One case-insensitive regular expression covers the name check: `/SECRET|PASSWORD|PRIVATE|TOKEN/i`.',
  ],
  explanation:
    'Vite copies exactly the `VITE_`-prefixed variables into the bundle, so this function is a model of what the browser will see, plus a guard. A name check is a cheap net, not a proof: a secret can hide in a harmless-sounding name, which is why the value check for `sk_live_` keys exists too. The real rule is simpler and stricter: nothing secret is ever given the prefix, because every visitor can open the built JavaScript.',
});

export default lesson(
  'env-config',
  'Environment Config Across Client and Server',
  `
## Two kinds of configuration

> **Retrieve from course 8.** The server reads \`process.env\` once at start-up, parses and validates every value, and fails fast with all the problems listed ([Process, argv, and env](/lesson/node-core/runtime/process-and-env)). The first item checks that. This lesson's new angle is the other half of a full-stack app: what the browser bundle sees, and why it can keep no secrets.

A CRUD app has two programs with two very different kinds of configuration:

| | Server (Express) | Client (the React bundle) |
|---|---|---|
| Read from | \`process.env\`, when the process starts | \`import.meta.env.VITE_*\`, **when you run the build** |
| Who can see it | Only the server | Everyone who opens the app: it is text inside the JavaScript file |
| Changing a value | Restart the server | Rebuild and redeploy the bundle |
| Holds | \`DATABASE_URL\`, \`SESSION_SECRET\`, secret API keys, \`PORT\` | The API base URL, feature flags, publishable keys |

### Worked example: what Vite does with \`import.meta.env\`

~~~js
// src/api.js, before the build
const base = import.meta.env.VITE_API_BASE_URL;   // 'https://api.example.com'
const secret = import.meta.env.SESSION_SECRET;     // undefined: no VITE_ prefix

// what ships to every browser after \`vite build\`
const base = 'https://api.example.com';
const secret = undefined;
~~~

Vite replaces \`import.meta.env.VITE_…\` with the literal value at build time. Variables without the prefix are not exposed at all, which is the safety net. The rule that follows: **a \`VITE_\` variable is public.** Prefixing \`DATABASE_URL\` or a Stripe secret key "so the page can use it" publishes it to the world, and no minifier or obfuscation changes that.

Two more consequences of build-time inlining:

- Every value is a **string**. \`VITE_FEATURE_BETA=false\` gives the string \`'false'\`, which is truthy. Compare explicitly: \`import.meta.env.VITE_FEATURE_BETA === 'true'\`.
- Changing a \`VITE_\` value on the server does nothing to a bundle that is already built. If one build must run in several environments, have the server expose a small public \`GET /api/config\` instead.

### Where each file lives

- \`.env\` files hold local values and are **not committed** (add them to \`.gitignore\`). Commit a \`.env.example\` that lists every variable name with a fake value, so a new developer knows what to set.
- CI and production set the real values in their own environment (the host's settings, a secrets manager), never in git.
- The server validates its variables at start-up (course 8) and refuses to start without \`SESSION_SECRET\`; the client has nothing secret to validate.

### Common mistakes

- Giving a secret the \`VITE_\` prefix because the client "needs" it. If the client needs a secret, the operation belongs on the server: the client calls your API, and the server calls the provider.
- Treating \`'false'\` and \`'0'\` from the environment as false.
- Committing \`.env\`, or pasting real values into \`.env.example\`.
- Expecting a server restart to change a value that was inlined into the bundle at build time.

### Build it for real

Config that fails fast at start-up is [ship-it, step: package.json scripts and config that fails fast](/projects/ship-it?step=package-config). task-web reads its API base URL the same way: one public value, no secrets.
`,
  [
    retrieve('node-core/runtime/validated-env-config', quiz({
      slug: 'retrieve-env-at-startup',
      title: 'When the server reads its config',
      prompt: 'Where should an Express server read and check `DATABASE_URL`, `PORT` and `SESSION_SECRET`?',
      options: [
        'Once at start-up: parse and validate them, and refuse to start with every missing key listed',
        'Inside each handler that needs them, so a changed variable takes effect without a restart',
        'From a `.env` file committed to git, so every developer and server runs with the same values',
        'Lazily on first use, falling back to an empty string so a missing key never crashes the app',
      ],
      answer: 0,
      skills: ['configuration'],
      explanation:
        'Reading the environment once at start-up and validating it turns a typo into an immediate, explicit failure instead of a 500 at 3 a.m. on the first request that touches the bad value. Course 8 owns this rule; this lesson adds the browser side.',
    })),
    quiz({
      slug: 'quiz-vite-public',
      title: 'What may be a VITE_ variable?',
      tier: 'core',
      prompt: 'Which of these is safe to set as a `VITE_` variable for the React app?',
      options: [
        '`VITE_API_BASE_URL=https://api.example.com`: the browser must know it anyway',
        '`VITE_SESSION_SECRET`: the client can sign its own session cookie and save a request',
        '`VITE_DATABASE_URL`: the list page can then read rows without going through the API',
        '`VITE_STRIPE_SECRET_KEY`: the checkout page needs it to create the payment itself',
      ],
      answer: 0,
      skills: ['configuration', 'security'],
      explanation:
        'Everything with the `VITE_` prefix is inlined into the bundle that every visitor downloads. The API base URL is public by nature. A session secret, a database URL or a secret API key in the bundle is a published secret: the operations that need them belong on the server.',
    }),
    outputEx({
      slug: 'output-env-strings',
      tier: 'core',
      code: code`
        const env = { VITE_API_URL: '/api', SESSION_SECRET: 's3cret', VITE_FEATURE_BETA: 'false', PORT: '3000' };
        const exposed = Object.fromEntries(Object.entries(env).filter(([key]) => key.startsWith('VITE_')));
        console.log(Object.keys(exposed).join(','));
        console.log(exposed.VITE_FEATURE_BETA ? 'beta on' : 'beta off');
        console.log(exposed.VITE_FEATURE_BETA === 'true' ? 'beta on' : 'beta off');
        console.log(typeof env.PORT);
      `,
      skills: ['configuration'],
      explanation:
        'Only the two `VITE_` keys survive the filter, as Vite does. The flag is the string `\'false\'`, which is truthy, so the plain check prints `beta on`; comparing with `\'true\'` gives the intended `beta off`. `PORT` is a string too: environment values are always text until you parse them.',
    }),
    clientEnv,
    quiz({
      slug: 'quiz-rebuild',
      title: 'The value that did not change',
      tier: 'extra',
      prompt: 'You change `VITE_API_BASE_URL` in the production environment and restart the server. The deployed React app still calls the old URL. Why?',
      options: [
        'The value was inlined into the JavaScript at build time; only a new build changes it',
        'Browsers cache environment variables for a day unless the server sends `no-store`',
        'Vite reads `VITE_` variables once on the first request after a deploy, then freezes them',
        'The server also has to re-export its environment to the client with `export -p`',
      ],
      answer: 0,
      skills: ['configuration'],
      explanation:
        '`vite build` replaced `import.meta.env.VITE_API_BASE_URL` with the string it had at that moment. The bundle never reads the environment again, so a restart changes nothing. Rebuild, or serve runtime settings from a public `/api/config` endpoint when one build must run in several environments.',
    }),
    quiz({
      slug: 'quiz-env-example',
      title: 'What a new developer needs',
      tier: 'extra',
      prompt: 'A new developer clones the repository and the server refuses to start: `missing SESSION_SECRET`. What should the repository have given them?',
      options: [
        'A committed `.env.example` listing every variable name with a fake value',
        'The team\'s real `.env` file, committed so that everyone starts with working values',
        'A default `SESSION_SECRET` hard-coded in the server, used when the variable is missing',
        'A `VITE_SESSION_SECRET` in the client config, so the browser can provide the value',
      ],
      answer: 0,
      skills: ['configuration'],
      explanation:
        '`.env.example` documents what to set without leaking anything; each developer copies it to an uncommitted `.env` and fills in local values. A committed real `.env` puts secrets in git history forever, and a hard-coded default secret means every install that forgets the variable shares one secret.',
    }),
    writtenEx({
      slug: 'explain-env-config',
      title: 'Explain it: client config versus server config',
      tier: 'core',
      difficulty: 2,
      prompt: 'In 2–3 sentences, explain which configuration may live in `VITE_` variables, which must stay in the server\'s environment, and why a `VITE_` value can never be kept secret.',
      solution: 'Vite inlines every VITE_ variable into the JavaScript bundle at build time, and anyone can read that file, so only public values belong there: the API base URL, a feature flag, a publishable key. Database URLs, session secrets and secret API keys stay in the server\'s environment, read and validated once at start-up.',
      rubric: [
        { id: 'inlined', label: 'Explains why: VITE_ values are inlined into the public bundle at build time, so every visitor can read them.' },
        { id: 'public', label: 'Gives an example of a value that is fine there (API base URL, feature flag, publishable key).' },
        { id: 'server', label: 'Keeps secrets (database URL, session secret, secret API keys) in the server environment, read at start-up.' },
      ],
      hints: ['Open the built JavaScript file in your head: what text is in it?'],
      skills: ['configuration', 'security'],
      explanation: 'Explaining a mechanism in your own words is the check that you can use it, not just recognise it. Compare your answer with the model and tick only the points you actually made.',
    }),
  ],
);
