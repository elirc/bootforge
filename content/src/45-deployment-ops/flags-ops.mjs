import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_ops.mjs';

const M = 'flags-ops';

const FNV = code`
  function fnv1a(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }
`;

const RULE = code`
  function matchRule(rule, user) {
    const v = user[rule.attribute];
    if (v === undefined) return false;
    if (rule.op === 'eq') return v === rule.value;
    if (rule.op === 'in') return rule.value.includes(v);
    if (rule.op === 'endsWith') return typeof v === 'string' && v.endsWith(rule.value);
    if (rule.op === 'gte') return typeof v === 'number' && v >= rule.value;
    return false;
  }
`;

const EVAL = code`
  function evaluateFlag(flag, user) {
    if (!flag.enabled) return { on: false, reason: 'disabled' };
    if (flag.targets?.off?.includes(user.id)) return { on: false, reason: 'target-off' };
    if (flag.targets?.on?.includes(user.id)) return { on: true, reason: 'target-on' };
    const i = (flag.rules ?? []).findIndex((r) => matchRule(r, user));
    if (i >= 0) return { on: true, reason: 'rule:' + i };
    if (fnv1a(flag.key + ':' + user.id) % 100 < (flag.percent ?? 0)) return { on: true, reason: 'rollout' };
    return { on: false, reason: 'default' };
  }
`;

/** Reference FNV-1a for test code. */
const TEST_FNV = 'const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };';

const LOGFMT = code`
  function parseLogfmt(line) {
    const out = {};
    const n = line.length;
    let i = 0;
    while (i < n) {
      while (i < n && line[i] === ' ') i++;
      if (i >= n) break;
      let key = '';
      while (i < n && line[i] !== '=' && line[i] !== ' ') key += line[i++];
      if (line[i] !== '=') {
        out[key] = true;
        continue;
      }
      i++;
      let value = '';
      if (line[i] === '"') {
        i++;
        while (i < n && line[i] !== '"') {
          if (line[i] === '\\\\' && i + 1 < n) {
            value += line[i + 1];
            i += 2;
          } else {
            value += line[i++];
          }
        }
        i++;
      } else {
        while (i < n && line[i] !== ' ') value += line[i++];
      }
      out[key] = value;
    }
    return out;
  }
`;

// ---------- Lesson 1: feature flags and percentage rollouts ----------

const flags = lesson('feature-flags', 'Feature flags and percentage rollouts', `
## Deploying is not releasing

A **feature flag** is a runtime switch around new code. The code ships to production turned off (deployed), and you turn it on later, for some users or all of them (released). That separation lets you merge unfinished work, test in production with staff accounts, roll out gradually, and turn a broken feature off in seconds without a deploy.

Common kinds of flags:

- **Release flags** guard new features and should be **deleted** once fully rolled out.
- **Ops flags / kill switches** turn off expensive or risky behavior during an incident and stay for good.
- **Experiment flags** split users into variants for A/B tests.
- **Permission flags** enable features for plans or roles.

A flag evaluation usually goes: flag disabled? off. User explicitly targeted? use that. A targeting rule matches (country, plan, email domain)? on. Otherwise, a **percentage rollout**.

### Percentage rollouts by hashing

Never use \`Math.random()\` for rollouts: a user would see the feature on one request and not the next. Instead, hash a stable string made of the **flag key and user id** into a bucket from 0 to 99, and enable the flag when \`bucket < percent\`.

\`\`\`js
function fnv1a(str) {
  let h = 0x811c9dc5;                         // FNV offset basis
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);                    // mix in one character
    h = Math.imul(h, 0x01000193) >>> 0;        // multiply by the FNV prime, keep 32 bits
  }
  return h >>> 0;
}
const bucket = (flagKey, userId) => fnv1a(flagKey + ':' + userId) % 100;
const inRollout = (flagKey, userId, percent) => bucket(flagKey, userId) < percent;
\`\`\`

The same user always lands in the same bucket, so their experience is stable. Raising the percentage from 10 to 30 keeps everyone who was already in (buckets 0 to 9 are still below 30); it only adds people. Including the flag key means each flag picks a **different** 10% of users, so the same unlucky people are not the guinea pigs for every rollout. FNV-1a is used here because it is tiny and deterministic; real flag services often use MurmurHash or SHA-based hashes for the same purpose. All flag evaluation in this lesson is plain JavaScript; there is no flag service.

### Common mistakes

- Random rollouts, so users flicker between old and new behavior.
- Hashing only the user id, so every flag's first 10% is the same group.
- Never deleting release flags. Old flags pile up into untested combinations of code paths.
- Evaluating targeting rules after the percentage, so an explicitly excluded user can still get the feature.
`, [
  quiz({
    slug: 'quiz-deploy-vs-release',
    prompt: 'A team ships a new checkout page behind a flag that is off. Which statement is true?',
    options: [
      'The code is deployed but not released; turning the flag on releases it without a new deploy',
      'The code is released but not deployed',
      'Nothing is in production until the flag is turned on',
      'Turning the flag on requires rebuilding the artifact, so the release is really a second deploy',
    ],
    answer: 0,
    hints: ['Where does the code physically run while the flag is off?'],
    explanation: 'The new code is in production (deployed) but no user reaches it until the flag turns on (released). Separating the two makes releases instant and reversible, and keeps deploys small and boring.',
  }),
  flashcard({
    slug: 'card-hash-not-random',
    front: 'Why are percentage rollouts based on a hash of flag key and user id instead of `Math.random()`?',
    back: 'A hash gives each user a **stable** bucket, so they get the same answer on every request and every server. Adding the flag key makes each flag choose a different set of users.',
    explanation: 'Random rollouts make users flicker between versions and make bugs impossible to reproduce.',
  }),
  outputEx({
    slug: 'output-sticky-buckets',
    prompt: 'Each user already has a stable bucket from 0 to 99. Predict the output as the rollout grows from 20% to 60%.',
    code: code`
      const buckets = { ada: 7, grace: 42, linus: 19, margaret: 88, ken: 55 };
      const enabled = (pct) => Object.keys(buckets).filter((u) => buckets[u] < pct);
      console.log(enabled(20).join(','));
      console.log(enabled(60).join(','));
      console.log(enabled(20).every((u) => enabled(60).includes(u)));
    `,
    hints: ['A user is in when their bucket is strictly below the percentage.'],
    explanation: 'At 20%, buckets 7 and 19 qualify. At 60%, 42 and 55 join them, and nobody leaves, because anything below 20 is also below 60. That monotonic growth is why bucket-based rollouts can be increased safely.',
  }),
  stepsEx({
    slug: 'worked-flag-evaluation',
    title: 'Evaluating a flag for one user',
    prompt: 'Walk through a flag evaluation in the standard order.',
    steps: [
      { text: 'Flag `new-checkout`: enabled, targets `{ on: ["qa-1"], off: ["vip-9"] }`, rules `[{ attribute: "email", op: "endsWith", value: "@shop.dev" }]` (staff), percent 10. User: `{ id: "vip-9", email: "lee@shop.dev" }`.',
        question: 'Is the flag on for vip-9?', options: ['Off: explicitly targeted off', 'On: staff email rule matches', 'Depends on the hash bucket'], answer: 0 },
      { text: 'Explicit targets come before rules, and `off` targets come first of all, so a VIP customer who complained can be pinned to the old checkout even though their email matches the staff rule.',
        question: 'Next user `{ id: "u-77", email: "kim@shop.dev" }`. What decides it?', options: ['The staff rule: on, reason rule:0', 'The 10% rollout bucket', 'It is off because u-77 is not a target'], answer: 0 },
      { text: 'No target matches, and rule 0 matches the email domain, so it is on with reason `rule:0`. Third user `{ id: "u-12", email: "sam@gmail.com" }`: no target, no rule.',
        question: 'How is u-12 decided?', options: ['fnv1a("new-checkout:u-12") % 100 < 10', 'Math.random() < 0.10', 'Always off until the rollout reaches 100%'], answer: 0 },
      { text: 'The percentage rollout hashes `"new-checkout:u-12"`. If the bucket is below 10 the flag is on (reason `rollout`); otherwise off (reason `default`). Returning a reason with every answer makes "why does this user see the new checkout?" a one-line lookup.' },
    ],
    hints: ['Order: disabled, off-targets, on-targets, rules, percentage.'],
    explanation: 'A fixed evaluation order makes flags predictable: explicit decisions beat general rules, and general rules beat chance. The reason string turns a support ticket into a quick answer.',
  }),
  fnEx({
    slug: 'fnv1a',
    title: 'Implement FNV-1a',
    difficulty: 1,
    prompt:
      'Export `fnv1a(str)`, the 32-bit FNV-1a hash. Start with `h = 0x811c9dc5`. For each character, XOR `h` with `str.charCodeAt(i)`, then multiply by `0x01000193` keeping 32 bits (`Math.imul(h, 0x01000193) >>> 0`). Return `h` as an unsigned number.',
    fn: 'fnv1a',
    cases: [
      { args: [''], expect: 2166136261 },
      { args: ['a'], expect: 3826002220 },
      { args: ['foobar'], expect: 3214735720 },
    ],
    starter: S('fnv1a(str)'),
    solution: FNV.replace('function fnv1a', 'export function fnv1a'),
    hints: ['`Math.imul` multiplies as 32-bit integers; `>>> 0` turns the result unsigned.'],
    explanation: 'Plain `*` would lose precision once the product exceeds 2^53, giving different answers from other implementations. `Math.imul` plus `>>> 0` reproduces the exact 32-bit arithmetic of the reference algorithm, so the same input hashes the same everywhere.',
  }),
  codeEx({
    slug: 'rollout-bucket',
    title: 'Buckets and rollouts',
    prompt:
      'Export two functions:\n\n' +
      '- `bucket(flagKey, userId)`: `fnv1a(flagKey + ":" + userId) % 100` (a number from 0 to 99).\n' +
      '- `inRollout(flagKey, userId, percent)`: true when the bucket is below `percent`.\n\n' +
      'Include your own `fnv1a` in the file.',
    starter: '// paste or rewrite fnv1a here\n\nexport function bucket(flagKey, userId) {\n  // your code here\n}\n\nexport function inRollout(flagKey, userId, percent) {\n  // your code here\n}\n',
    solution: FNV + '\n\n' + code`
      export function bucket(flagKey, userId) {
        return fnv1a(flagKey + ':' + userId) % 100;
      }

      export function inRollout(flagKey, userId, percent) {
        return bucket(flagKey, userId) < percent;
      }
    `,
    tests: [
      t('matches the reference hash', `${has('bucket')}${has('inRollout')}
        ${TEST_FNV}
        for (const u of ['u-1', 'u-2', 'ada', 'grace@example.com']) {
          assert.equal(mod.bucket('new-checkout', u), fnv('new-checkout:' + u) % 100, u);
        }
        assert.equal(mod.inRollout('f', 'x', 0), false);
        assert.equal(mod.inRollout('f', 'x', 100), true);`),
      t('rollouts are stable, monotonic, and close to the target share', `${has('inRollout')}
        const users = Array.from({ length: 5000 }, (_, i) => 'user-' + i);
        const at = (p) => users.filter((u) => mod.inRollout('search-v2', u, p));
        const ten = at(10), thirty = at(30);
        assert.ok(ten.length > 400 && ten.length < 600, 'about 10% (got ' + ten.length + ')');
        assert.ok(ten.every((u) => thirty.includes(u)), 'raising the percentage keeps existing users');
        assert.deepStrictEqual(at(10), ten, 'same answer every time');`),
      t('different flags pick different users', `${has('bucket')}
        const users = Array.from({ length: 1000 }, (_, i) => 'user-' + i);
        const same = users.filter((u) => mod.bucket('flag-a', u) === mod.bucket('flag-b', u)).length;
        assert.ok(same < 50, 'the flag key must be part of the hash input');`),
    ],
    hints: ['Hash the flag key, a colon, and the user id as one string.', 'Use `<`, not `<=`, so 0% means nobody and 100% means everybody.'],
    explanation: 'Buckets make rollouts deterministic: the same user gets the same answer on every server, and percentages only ever add users as they grow. The separator and flag key keep different flags from selecting the same users.',
    skills: ['deployment'],
  }),
  fnEx({
    slug: 'match-rule',
    title: 'Match a targeting rule',
    difficulty: 1,
    prompt:
      'Export `matchRule(rule, user)` for rules `{ attribute, op, value }`. If the user has no such attribute (`undefined`), return false. Supported ops: `"eq"` (strict equality), `"in"` (`value` is an array containing it), `"endsWith"` (string attribute ending with `value`), `"gte"` (number attribute `>= value`). Unknown ops return false.',
    fn: 'matchRule',
    cases: [
      { args: [{ attribute: 'country', op: 'in', value: ['NZ', 'AU'] }, { id: 'u1', country: 'NZ' }], expect: true },
      { args: [{ attribute: 'email', op: 'endsWith', value: '@shop.dev' }, { id: 'u2', email: 'kim@shop.dev' }], expect: true },
      { args: [{ attribute: 'plan', op: 'eq', value: 'pro' }, { id: 'u3', plan: 'free' }], expect: false },
      { args: [{ attribute: 'appVersion', op: 'gte', value: 42 }, { id: 'u4', appVersion: 42 }], expect: true },
      { args: [{ attribute: 'appVersion', op: 'gte', value: 42 }, { id: 'u5', appVersion: '43' }], expect: false },
      { args: [{ attribute: 'beta', op: 'eq', value: true }, { id: 'u6' }], expect: false },
      { args: [{ attribute: 'plan', op: 'regex', value: '.*' }, { id: 'u7', plan: 'pro' }], expect: false },
    ],
    starter: S('matchRule(rule, user)'),
    solution: RULE.replace('function matchRule', 'export function matchRule'),
    hints: ['Read the attribute once and bail out if it is `undefined`.', 'Check the type for `endsWith` and `gte` so a string version number does not sneak through.'],
    explanation: 'Targeting rules let you release to staff, a country, or a plan before everyone. Failing closed (false for missing attributes, wrong types, and unknown ops) means a malformed rule never accidentally enables a feature for everybody.',
  }),
  fnEx({
    slug: 'evaluate-flag',
    title: 'Evaluate a flag with a reason',
    prompt:
      'Export `evaluateFlag(flag, user)` returning `{ on, reason }`. `flag` is `{ key, enabled, targets?: { on, off }, rules?, percent? }`. Check in order:\n\n' +
      '1. Not enabled: off, `"disabled"`.\n' +
      '2. User id in `targets.off`: off, `"target-off"`.\n' +
      '3. User id in `targets.on`: on, `"target-on"`.\n' +
      '4. The first rule that matches (rules from `matchRule`): on, `"rule:<index>"`.\n' +
      '5. `fnv1a(key + ":" + user.id) % 100 < percent` (missing percent is 0): on, `"rollout"`.\n' +
      '6. Otherwise off, `"default"`.',
    fn: 'evaluateFlag',
    cases: [
      { args: [{ key: 'new-checkout', enabled: false, percent: 100 }, { id: 'u1' }], expect: { on: false, reason: 'disabled' } },
      { args: [{ key: 'new-checkout', enabled: true, targets: { on: ['vip-9'], off: ['vip-9'] }, percent: 100 }, { id: 'vip-9' }], expect: { on: false, reason: 'target-off' } },
      { args: [{ key: 'new-checkout', enabled: true, targets: { on: ['qa-1'], off: [] }, percent: 0 }, { id: 'qa-1' }], expect: { on: true, reason: 'target-on' } },
      { args: [{ key: 'new-checkout', enabled: true, rules: [{ attribute: 'plan', op: 'eq', value: 'pro' }, { attribute: 'email', op: 'endsWith', value: '@shop.dev' }], percent: 0 }, { id: 'u2', email: 'kim@shop.dev', plan: 'free' }], expect: { on: true, reason: 'rule:1' } },
      { args: [{ key: 'new-checkout', enabled: true, percent: 100 }, { id: 'u3' }], expect: { on: true, reason: 'rollout' } },
      { args: [{ key: 'new-checkout', enabled: true }, { id: 'u4' }], expect: { on: false, reason: 'default' } },
    ],
    starter: S('evaluateFlag(flag, user)'),
    solution: FNV + '\n\n' + RULE + '\n\n' + EVAL.replace('function evaluateFlag', 'export function evaluateFlag'),
    hints: ['Use optional chaining for `targets` and default `rules` to `[]`.', '`findIndex` gives you both "did a rule match?" and its index.'],
    explanation: 'The order encodes intent: an operator\'s explicit "off" wins over everything, explicit "on" wins over rules, and chance comes last. Returning the reason makes debugging and support possible ("you are in the 10% rollout").',
    skills: ['deployment'],
  }),
  parsonsEx({
    slug: 'parsons-in-rollout',
    title: 'A deterministic rollout check',
    prompt: 'Arrange the lines into `isEnabled(flag, userId)`: off when disabled, on for allow-listed users, otherwise use the stable bucket for this flag and user. (`fnv1a` is defined.)',
    lines: [
      'function isEnabled(flag, userId) {',
      '  if (!flag.enabled) return false;',
      '  if (flag.allow.includes(userId)) return true;',
      "  const bucket = fnv1a(flag.key + ':' + userId) % 100;",
      '  return bucket < flag.percent;',
      '}',
    ],
    distractors: ['  const bucket = Math.floor(Math.random() * 100);'],
    hints: ['The bucket must be the same on every request for the same user.'],
    explanation: 'The disabled check comes first so a kill switch always wins, then the allow list, then the hash. The random distractor would give a user a different answer on each request.',
  }),
  spotEx({
    slug: 'spot-random-rollout',
    title: 'Users flicker between checkouts',
    prompt: 'With `new-checkout` at 20%, support tickets say the checkout page "keeps changing" when customers refresh, and a few orders failed because the cart was built in one checkout and submitted from the other. Click the line that causes it.',
    code: code`
      function isEnabled(flag, user) {
        if (!flag.enabled) return false;
        if (flag.allow.includes(user.id)) return true;
        return Math.random() * 100 < flag.percent;
      }`,
    bugLines: [4],
    hints: ['What does this return for the same user on two requests?'],
    explanation: 'A fresh random number per request gives each user a 20% chance on every page view, so they bounce between versions. Use a stable bucket from a hash of the flag key and user id instead.',
    skills: ['debugging', 'deployment'],
  }),
  fillEx({
    slug: 'fill-bucket',
    title: 'Complete the bucket functions',
    prompt: 'Fill the blanks so each flag hashes "flagKey:userId" into a bucket from 0 to 99, and users below the percentage are in the rollout.',
    template: 'function bucket(flagKey, userId) {\n  return fnv1a(flagKey + ___ + userId) ___ 100;\n}\n\nfunction inRollout(flagKey, userId, percent) {\n  return bucket(flagKey, userId) ___ percent;\n}',
    blanks: [["':'", '":"'], ['%'], ['<']],
    hints: ['The separator is a single character between key and id.', 'Which operator maps any integer into 0 to 99?'],
    explanation: 'The separator prevents ambiguous inputs (flag "ab" with user "c" versus flag "a" with user "bc"). `% 100` maps the hash to a bucket, and `<` makes 0% mean nobody and 100% mean everyone.',
  }),
  fnEx({
    slug: 'stale-flags',
    title: 'Find flags to clean up',
    prompt:
      'Export `staleFlags(flags, refs, now)`. Flags are `{ key, type, percent, updatedAt }` (times in ms), and `refs[key]` is how many places in the code read the flag. Return `[{ key, reason }]` sorted by key:\n\n' +
      '- `"unused"`: no code references (missing or 0), for any type.\n' +
      '- `"fully-rolled-out"`: a `"release"` flag at 100% not updated for **more than** 30 days.\n' +
      '- `"abandoned"`: a `"release"` flag at 0% not updated for more than 30 days.\n\n' +
      'Other flags (including `"ops"` kill switches) are not reported.',
    fn: 'staleFlags',
    cases: [
      { args: [[
        { key: 'search-v2', type: 'release', percent: 100, updatedAt: 0 },
        { key: 'new-checkout', type: 'release', percent: 40, updatedAt: 0 },
        { key: 'disable-recs', type: 'ops', percent: 0, updatedAt: 0 },
        { key: 'dark-mode', type: 'release', percent: 0, updatedAt: 0 },
        { key: 'old-banner', type: 'experiment', percent: 50, updatedAt: 0 },
      ], { 'search-v2': 3, 'new-checkout': 5, 'disable-recs': 1, 'dark-mode': 2 }, 40 * 86400000],
        expect: [{ key: 'dark-mode', reason: 'abandoned' }, { key: 'old-banner', reason: 'unused' }, { key: 'search-v2', reason: 'fully-rolled-out' }] },
      { args: [[{ key: 'fresh', type: 'release', percent: 100, updatedAt: 10 * 86400000 }], { fresh: 1 }, 40 * 86400000], expect: [] },
      { args: [[{ key: 'edge', type: 'release', percent: 100, updatedAt: 0 }], { edge: 1 }, 30 * 86400000], expect: [] },
    ],
    starter: S('staleFlags(flags, refs, now)'),
    solution: code`
      const DAY = 86400000;

      export function staleFlags(flags, refs, now) {
        const out = [];
        for (const f of flags) {
          const old = now - f.updatedAt > 30 * DAY;
          if (!(refs[f.key] > 0)) out.push({ key: f.key, reason: 'unused' });
          else if (f.type === 'release' && old && f.percent === 100) out.push({ key: f.key, reason: 'fully-rolled-out' });
          else if (f.type === 'release' && old && f.percent === 0) out.push({ key: f.key, reason: 'abandoned' });
        }
        return out.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
      }
    `,
    hints: ['`refs[key] > 0` is false for both missing and zero.', 'Exactly 30 days old is not "more than" 30 days.'],
    explanation: 'Release flags are temporary by design. Once one has sat at 100% for a month, the old code path is dead weight that nobody tests; at 0% for a month, the new path probably is. Kill switches are permanent, so age alone is no reason to remove them.',
  }),
  matchEx({
    slug: 'match-flag-types',
    prompt: 'Match each kind of flag with how it is used.',
    pairs: [
      ['Release flag', 'Hides unfinished work, rolls it out, then gets deleted'],
      ['Kill switch', 'Lets operators turn off a risky feature during an incident; kept long term'],
      ['Experiment flag', 'Splits users into variants to compare a metric'],
      ['Permission flag', 'Enables a feature for certain plans or roles'],
    ],
    hints: ['Which kind is meant to be temporary?'],
    explanation: 'Knowing a flag\'s kind tells you its lifetime: release and experiment flags should be removed, kill switches and permission flags are part of the product.',
  }),
  codeEx({
    slug: 'assign-variant',
    title: 'Weighted experiment variants',
    prompt:
      'Export `assignVariant(experimentKey, userId, variants)` where `variants` is `[{ name, weight }]` with positive integer weights. Compute `point = fnv1a(experimentKey + ":" + userId) % total` (total of all weights), then return the name of the first variant whose cumulative weight is greater than `point`. Include your own `fnv1a`.',
    starter: S('assignVariant(experimentKey, userId, variants)', '// paste or rewrite fnv1a here'),
    solution: FNV + '\n\n' + code`
      export function assignVariant(experimentKey, userId, variants) {
        const total = variants.reduce((sum, v) => sum + v.weight, 0);
        const point = fnv1a(experimentKey + ':' + userId) % total;
        let acc = 0;
        for (const v of variants) {
          acc += v.weight;
          if (point < acc) return v.name;
        }
        return variants[variants.length - 1].name;
      }
    `,
    tests: [
      t('matches the reference assignment', `${has('assignVariant')}
        ${TEST_FNV}
        const variants = [{ name: 'control', weight: 50 }, { name: 'one-page', weight: 30 }, { name: 'express', weight: 20 }];
        for (const u of ['u-1', 'u-2', 'u-3', 'u-4', 'u-5', 'ada']) {
          const p = fnv('checkout-test:' + u) % 100;
          const want = p < 50 ? 'control' : p < 80 ? 'one-page' : 'express';
          assert.equal(mod.assignVariant('checkout-test', u, variants), want, u);
        }`),
      t('respects weights and is stable', `${has('assignVariant')}
        const variants = [{ name: 'a', weight: 3 }, { name: 'b', weight: 1 }];
        const users = Array.from({ length: 4000 }, (_, i) => 'user-' + i);
        const a = users.filter((u) => mod.assignVariant('exp', u, variants) === 'a').length;
        assert.ok(a > 2800 && a < 3200, 'about 75% in a (got ' + a + ')');
        assert.equal(mod.assignVariant('exp', 'user-7', variants), mod.assignVariant('exp', 'user-7', variants));
        assert.equal(mod.assignVariant('exp', 'x', [{ name: 'only', weight: 5 }]), 'only');`),
      t("matches the cumulative-weight rule for several users", "const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }; const v = [{ name: 'a', weight: 1 }, { name: 'b', weight: 2 }, { name: 'c', weight: 1 }]; for (const id of ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8']) { const p = fnv('exp:' + id) % 4; assert.equal(mod.assignVariant('exp', id, v), p < 1 ? 'a' : p < 3 ? 'b' : 'c', id); } assert.equal(mod.assignVariant('exp', 'u1', [{ name: 'only', weight: 5 }]), 'only');"),
      t("the same user always gets the same variant", "const v = [{ name: 'control', weight: 50 }, { name: 'treatment', weight: 50 }]; const first = mod.assignVariant('checkout', 'user-42', v); for (let i = 0; i < 5; i++) assert.equal(mod.assignVariant('checkout', 'user-42', v), first); assert.ok(['control', 'treatment'].includes(first));"),
    ],
    hints: ["Sum the weights first to get `total`, then `point = fnv1a(experimentKey + ':' + userId) % total`. The same user and experiment always land on the same point.", 'Walk the variants adding weights until the running total passes `point`.'],
    explanation: 'Experiments need the same stability as rollouts: a user who switched variants mid-test would pollute both groups. Weighted ranges over a hashed point give each user one permanent variant with the requested proportions.',
    skills: ['deployment'],
  }),
  codeEx({
    slug: 'flag-client',
    title: 'Challenge: a flag client with overrides and exposure counts',
    difficulty: 3,
    prompt:
      'Export `createFlagClient(flags)` (a list of flag configs as in `evaluateFlag`). Return an object with:\n\n' +
      '- `evaluate(key, user)`: unknown key gives `{ on: false, reason: "unknown" }`. Otherwise an override for this user (see below) gives `{ on: value, reason: "override" }`. Otherwise use the `evaluateFlag` rules (disabled, targets, rules, hashed percentage, default).\n' +
      '- `setOverride(key, userId, value)` and `clearOverride(key, userId)`: per-user forced values (for support and QA).\n' +
      '- `update(flag)`: replace (or add) a flag config by its key.\n' +
      '- `exposures()`: a copy of `{ [key]: { on, off } }` counting every evaluation of a known flag.\n\n' +
      'Include your own helpers. Store copies so later changes to the input do not leak in.',
    starter: S('createFlagClient(flags)'),
    solution: FNV + '\n\n' + RULE + '\n\n' + EVAL + '\n\n' + code`
      export function createFlagClient(flags) {
        const config = new Map(flags.map((f) => [f.key, structuredClone(f)]));
        const overrides = new Map();
        const counts = {};
        return {
          evaluate(key, user) {
            const flag = config.get(key);
            if (!flag) return { on: false, reason: 'unknown' };
            const forced = overrides.get(key);
            const result = forced && forced.has(user.id) ? { on: forced.get(user.id), reason: 'override' } : evaluateFlag(flag, user);
            counts[key] ??= { on: 0, off: 0 };
            counts[key][result.on ? 'on' : 'off'] += 1;
            return result;
          },
          setOverride(key, userId, value) {
            if (!overrides.has(key)) overrides.set(key, new Map());
            overrides.get(key).set(userId, value);
          },
          clearOverride(key, userId) {
            overrides.get(key)?.delete(userId);
          },
          update(flag) {
            config.set(flag.key, structuredClone(flag));
          },
          exposures() {
            return structuredClone(counts);
          },
        };
      }
    `,
    tests: [
      t('evaluates with the standard order', `${has('createFlagClient')}
        ${TEST_FNV}
        const flags = [{ key: 'search-v2', enabled: true, targets: { on: ['qa'], off: [] }, rules: [{ attribute: 'plan', op: 'eq', value: 'pro' }], percent: 30 }];
        const c = mod.createFlagClient(flags);
        flags[0].enabled = false;
        assert.deepStrictEqual(c.evaluate('search-v2', { id: 'qa' }), { on: true, reason: 'target-on' }, 'input changes must not leak in');
        assert.deepStrictEqual(c.evaluate('search-v2', { id: 'p1', plan: 'pro' }), { on: true, reason: 'rule:0' });
        for (const id of ['u-1', 'u-2', 'u-3', 'u-4']) {
          const on = fnv('search-v2:' + id) % 100 < 30;
          assert.deepStrictEqual(c.evaluate('search-v2', { id }), on ? { on: true, reason: 'rollout' } : { on: false, reason: 'default' }, id);
        }
        assert.deepStrictEqual(c.evaluate('nope', { id: 'u-1' }), { on: false, reason: 'unknown' });`),
      t('overrides, updates, and exposure counts', `${has('createFlagClient')}
        const c = mod.createFlagClient([{ key: 'beta', enabled: true, percent: 0 }]);
        assert.equal(c.evaluate('beta', { id: 'kim' }).on, false);
        c.setOverride('beta', 'kim', true);
        assert.deepStrictEqual(c.evaluate('beta', { id: 'kim' }), { on: true, reason: 'override' });
        assert.deepStrictEqual(c.evaluate('beta', { id: 'lee' }), { on: false, reason: 'default' });
        c.update({ key: 'beta', enabled: false, percent: 100 });
        assert.deepStrictEqual(c.evaluate('beta', { id: 'kim' }), { on: true, reason: 'override' }, 'overrides beat config');
        c.clearOverride('beta', 'kim');
        assert.deepStrictEqual(c.evaluate('beta', { id: 'kim' }), { on: false, reason: 'disabled' });
        c.evaluate('ghost', { id: 'kim' });
        const ex = c.exposures();
        assert.deepStrictEqual(ex, { beta: { on: 2, off: 3 } });
        ex.beta.on = 99;
        assert.equal(c.exposures().beta.on, 2, 'exposures returns a copy');`),
      t("overrides clear, updates apply, unknown flags are not counted", "const c = mod.createFlagClient([{ key: 'f', enabled: false }]); assert.deepStrictEqual(c.evaluate('nope', { id: 'u' }), { on: false, reason: 'unknown' }); c.setOverride('f', 'u', true); assert.deepStrictEqual(c.evaluate('f', { id: 'u' }), { on: true, reason: 'override' }); c.clearOverride('f', 'u'); assert.deepStrictEqual(c.evaluate('f', { id: 'u' }), { on: false, reason: 'disabled' }); c.update({ key: 'f', enabled: true, targets: { on: ['u'] } }); assert.deepStrictEqual(c.evaluate('f', { id: 'u' }), { on: true, reason: 'target-on' }); assert.deepStrictEqual(c.exposures(), { f: { on: 2, off: 1 } });"),
    ],
    hints: ['Reuse `fnv1a`, `matchRule`, and `evaluateFlag` as private helpers.', 'Keep overrides in a `Map` of `Map`s: flag key, then user id.', 'Count after computing the result, only for known flags.'],
    explanation: 'This is the core of every flag SDK: config, per-user overrides for support and QA, the standard evaluation order, and exposure counts that feed experiment analysis and tell you when a flag stopped being used. Copying config on the way in keeps a caller from changing live flags by accident.',
    skills: ['deployment', 'closures'],
  }),
  codeEx({
    slug: 'rollout-change',
    title: 'Who is affected by a percentage change?',
    reviewOf: ref(M, 'feature-flags', 'flag-client'),
    prompt:
      'Before changing a rollout, support wants to know who will notice. Export `rolloutChange(flagKey, userIds, fromPercent, toPercent)` returning `{ gained, lost }` (user ids in input order): users whose bucket (`fnv1a(flagKey + ":" + id) % 100`) is in `[fromPercent, toPercent)` gain the feature when the percentage rises; users in `[toPercent, fromPercent)` lose it when it falls. Include your own `fnv1a`.',
    starter: S('rolloutChange(flagKey, userIds, fromPercent, toPercent)', '// paste or rewrite fnv1a here'),
    solution: FNV + '\n\n' + code`
      export function rolloutChange(flagKey, userIds, fromPercent, toPercent) {
        const b = (id) => fnv1a(flagKey + ':' + id) % 100;
        return {
          gained: userIds.filter((id) => b(id) >= fromPercent && b(id) < toPercent),
          lost: userIds.filter((id) => b(id) >= toPercent && b(id) < fromPercent),
        };
      }
    `,
    tests: [
      t('matches the reference buckets', `${has('rolloutChange')}
        ${TEST_FNV}
        const ids = Array.from({ length: 200 }, (_, i) => 'acct-' + i);
        const b = (id) => fnv('pricing-page:' + id) % 100;
        const up = mod.rolloutChange('pricing-page', ids, 10, 40);
        assert.deepStrictEqual(up.gained, ids.filter((id) => b(id) >= 10 && b(id) < 40));
        assert.deepStrictEqual(up.lost, [], 'raising a hashed rollout never removes anyone');
        const down = mod.rolloutChange('pricing-page', ids, 40, 5);
        assert.deepStrictEqual(down.lost, ids.filter((id) => b(id) >= 5 && b(id) < 40));
        assert.deepStrictEqual(down.gained, []);
        assert.deepStrictEqual(mod.rolloutChange('pricing-page', ids, 25, 25), { gained: [], lost: [] });`),
      t("0 to 100 gains everyone, in input order", "assert.deepStrictEqual(mod.rolloutChange('k', ['c', 'a', 'b'], 0, 100), { gained: ['c', 'a', 'b'], lost: [] });"),
      t("100 to 0 loses everyone", "assert.deepStrictEqual(mod.rolloutChange('k', ['c', 'a', 'b'], 100, 0), { gained: [], lost: ['c', 'a', 'b'] }); assert.deepStrictEqual(mod.rolloutChange('k', [], 0, 50), { gained: [], lost: [] });"),
    ],
    hints: ['Compute each user\'s bucket once with a small helper.', 'Use half-open ranges: include the lower bound, exclude the upper.'],
    explanation: 'Because buckets are stable, the effect of a percentage change is exactly predictable: raising it only adds users, and lowering it only removes them. That predictability is what lets support warn the right customers before a rollback.',
  }),
]);

// ---------- Lesson 2: logs, deploy markers, and incidents ----------

const incidents = lesson('logs-incidents', 'Logs, deploy markers, and incidents', `
## When a deploy goes wrong

Most production incidents start with a change: a deploy, a config edit, a flag flip. So the first questions in an incident are "what changed?" and "when?". Answering them quickly depends on logs that carry the **version** that produced them and on **deploy markers**: a record of each deploy's time and version.

Many services log in **logfmt**: \`key=value\` pairs separated by spaces, with double quotes around values that contain spaces.

\`\`\`text
at=2026-10-17T14:03:12Z level=error status=502 version=v42 msg="payment provider timeout"
\`\`\`

It is easy for people to read and easy for machines to parse, as long as the parser respects quotes.

### Worked example: parsing logfmt

\`\`\`js
// 'status=502 msg="card declined" retry'
// read key "status", see "=", read bare value "502"
// read key "msg", see "=", see a quote: read until the closing quote, giving "card declined"
// read key "retry", no "=": a flag, value true
// result: { status: '502', msg: 'card declined', retry: true }
\`\`\`

The parser walks the line character by character. A naive \`line.split(' ')\` would cut \`"card declined"\` in two.

### The incident loop

1. **Detect**: an alert fires or a user reports. *Time to detect* is measured from the start of impact.
2. **Mitigate**: stop the bleeding. If a deploy went out shortly before the start, **roll back first** and debug later.
3. **Resolve**: fix the root cause properly.
4. **Learn**: a **blameless postmortem** with a timeline, impact, causes, and action items. It asks how the system allowed the mistake, not who made it.

In this lesson you parse log lines, compare error rates before and after deploy markers, and compute incident metrics, all from plain strings and numbers. Overall log design and percentile metrics are covered in the system design courses; here the focus is deploys.

### Common mistakes

- Logs without a version field, so you cannot tell old and new instances apart during a rollout.
- Debugging a fresh deploy in production for an hour instead of rolling back in two minutes.
- Counting 4xx responses as server errors, so bots hitting missing pages look like a broken release.
- Postmortems that end with "be more careful" instead of a concrete change to tests, alerts, or tooling.
`, [
  quiz({
    slug: 'quiz-mitigate-first',
    prompt: 'Checkout errors jumped from 0.2% to 9% four minutes after version v42 was deployed. What should the on-call engineer do first?',
    options: [
      'Roll back to v41, then investigate v42 once errors recover',
      'Read the v42 diff line by line to find the bug before acting',
      'Add more logging to v42 and redeploy it',
      'Wait 30 minutes to see whether the errors go away',
    ],
    answer: 0,
    hints: ['Which option reduces user impact fastest?'],
    explanation: 'A strong correlation with a recent deploy and a known-good previous version make rollback the fastest mitigation. Investigating while users fail extends the incident; the diff will still be there after the rollback.',
    skills: ['deployment', 'reliability'],
  }),
  flashcard({
    slug: 'card-incident-times',
    front: 'What do time to detect, time to mitigate, and time to resolve measure?',
    back: 'All three start when impact began. **Detect**: until someone knew. **Mitigate**: until user impact stopped (often a rollback). **Resolve**: until the underlying cause was fixed.',
    explanation: 'Tracking them separately shows whether to invest in alerting (detect), deploy tooling (mitigate), or engineering quality (resolve).',
    skills: ['observability'],
  }),
  outputEx({
    slug: 'output-naive-split',
    prompt: 'This parser splits a logfmt line on spaces. Predict what it prints.',
    code: code`
      const line = 'status=502 msg="card declined" version=v42';
      const out = {};
      for (const part of line.split(' ')) {
        const [key, value] = part.split('=');
        out[key] = value;
      }
      console.log(Object.keys(out).length);
      console.log(out.msg);
      console.log(out['declined"']);
    `,
    hints: ['How many pieces does `split(" ")` produce?', 'What happens to a piece with no `=`?'],
    explanation: 'Splitting on spaces cuts the quoted message into `msg="card` and `declined"`. The second piece has no `=`, so it becomes a key with value `undefined`. Four keys instead of three, and a broken message: a real parser must track quotes.',
  }),
  stepsEx({
    slug: 'worked-bad-deploy',
    title: 'Finding the deploy that broke things',
    prompt: 'Use deploy markers and error rates to find which deploy caused a spike.',
    steps: [
      { text: 'Deploys today: v40 at 09:00, v41 at 11:30, v42 at 14:00. Server error rate (5xx) in the 30 minutes before and after each deploy: v40 0.3% → 0.3%, v41 0.3% → 0.4%, v42 0.4% → 6.1%.',
        question: 'Which deploy is the prime suspect?', options: ['v42', 'v41', 'v40'], answer: 0 },
      { text: 'v42 is the only deploy followed by a large jump (about 15× higher). v41\'s change from 0.3% to 0.4% is within normal noise.',
        question: 'Before rolling back, what quick check strengthens the case?', options: ['Errors grouped by version: are they almost all from v42 instances?', 'Re-reading the v40 changelog', 'Checking disk space on the CI runners that built and pushed the v42 artifact'], answer: 0 },
      { text: 'Grouping the 5xx log lines by their `version` field shows 97% come from v42 instances (the rest from v41 instances still draining). Old and new versions ran side by side during the rollout, so this is strong evidence.',
        question: 'What is the mitigation?', options: ['Roll back to v41', 'Roll forward with a quick fix written now', 'Restart all v42 instances'], answer: 0 },
      { text: 'Roll back to v41: it was healthy for hours and the rollback is a known, fast operation. Errors drop back to 0.4% within minutes. Then the team finds the bug in v42 calmly and adds a test so the next deploy cannot repeat it.' },
    ],
    hints: ['Compare each deploy\'s before and after windows.'],
    explanation: 'Deploy markers plus a version field in every log line turn "something is broken" into "v42 is broken" in minutes. That is why both are cheap investments with a large payoff.',
    skills: ['deployment', 'observability'],
  }),
  fnEx({
    slug: 'parse-logfmt',
    title: 'Parse a logfmt line',
    prompt:
      'Export `parseLogfmt(line)` that returns an object of string values:\n\n' +
      '- Pairs are separated by one or more spaces.\n' +
      '- `key=value` gives a string value (no number conversion). `key=` gives `""`.\n' +
      '- A value starting with `"` runs to the next unescaped `"`, and may contain spaces. Inside quotes, a backslash makes the next character literal (`\\"` gives `"`).\n' +
      '- A bare `key` with no `=` gives `true`.',
    fn: 'parseLogfmt',
    cases: [
      { args: ['at=2026-10-17T14:03:12Z level=error status=502 version=v42 msg="payment provider timeout"'], expect: { at: '2026-10-17T14:03:12Z', level: 'error', status: '502', version: 'v42', msg: 'payment provider timeout' } },
      { args: ['msg="say \\"hi\\"" retry'], expect: { msg: 'say "hi"', retry: true } },
      { args: ['empty=  x=1'], expect: { empty: '', x: '1' } },
      { args: [''], expect: {} },
      { args: ['path="/a b" path=/c'], expect: { path: '/c' } },
    ],
    starter: S('parseLogfmt(line)'),
    solution: LOGFMT.replace('function parseLogfmt', 'export function parseLogfmt'),
    hints: ['Walk the string with an index: skip spaces, read a key up to `=` or a space, then read a value.', 'For a quoted value, loop until the closing quote, handling a backslash by taking the next character as-is.'],
    explanation: 'A character-by-character parser handles quotes and escapes that `split` cannot. Keeping values as strings is deliberate: the parser does not know whether `"007"` is a number or an id, so conversion belongs to the code that uses each field.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'error-rate-by-version',
    title: 'Error rate per version',
    difficulty: 1,
    prompt:
      'Export `errorRateByVersion(records)` for records `{ version, status }`. Return `{ [version]: { requests, errors, rate } }`, where errors are statuses of 500 and above and `rate` is `errors / requests` rounded to 4 decimal places.',
    fn: 'errorRateByVersion',
    cases: [
      { args: [[{ version: 'v41', status: 200 }, { version: 'v42', status: 502 }, { version: 'v42', status: 200 }, { version: 'v41', status: 404 }, { version: 'v42', status: 500 }]],
        expect: { v41: { requests: 2, errors: 0, rate: 0 }, v42: { requests: 3, errors: 2, rate: 0.6667 } } },
      { args: [[]], expect: {} },
    ],
    starter: S('errorRateByVersion(records)'),
    solution: code`
      export function errorRateByVersion(records) {
        const out = {};
        for (const r of records) {
          const s = (out[r.version] ??= { requests: 0, errors: 0, rate: 0 });
          s.requests += 1;
          if (r.status >= 500) s.errors += 1;
        }
        for (const s of Object.values(out)) s.rate = Math.round((s.errors / s.requests) * 10000) / 10000;
        return out;
      }
    `,
    hints: ['Accumulate counts first, compute rates in a second pass.', '`Math.round(x * 10000) / 10000` rounds to 4 decimals.'],
    explanation: 'During a rollout both versions serve traffic, so splitting by version compares them under identical conditions. A 404 is the client asking for something missing, not the server failing, so it does not count.',
    skills: ['observability', 'data-transformation'],
  }),
  fnEx({
    slug: 'deploy-impact',
    title: 'Before and after a deploy',
    prompt:
      'Export `deployImpact(records, deployAt, windowMs)` for records `{ at, status }`. The **before** window is `[deployAt - windowMs, deployAt)` and the **after** window is `[deployAt, deployAt + windowMs)`. Count `{ requests, errors }` (status >= 500) in each. The verdict is `"regression"` when the after window has at least 5 errors **and** its error rate is more than twice the before rate; otherwise `"ok"`. Return `{ before, after, verdict }`.',
    fn: 'deployImpact',
    cases: [
      { args: [[{ at: 100, status: 200 }, { at: 200, status: 500 }, { at: 950, status: 200 }, { at: 1000, status: 502 }, { at: 1100, status: 503 }, { at: 1200, status: 500 }, { at: 1300, status: 500 }, { at: 1400, status: 504 }, { at: 1500, status: 200 }, { at: 2500, status: 500 }], 1000, 1000],
        expect: { before: { requests: 3, errors: 1 }, after: { requests: 6, errors: 5 }, verdict: 'regression' } },
      { args: [[{ at: 10, status: 500 }, { at: 20, status: 200 }, { at: 60, status: 500 }, { at: 70, status: 200 }], 50, 50], expect: { before: { requests: 2, errors: 1 }, after: { requests: 2, errors: 1 }, verdict: 'ok' } },
      { args: [[{ at: 0, status: 200 }, { at: 5, status: 500 }, { at: 6, status: 500 }, { at: 7, status: 500 }, { at: 8, status: 500 }, { at: 9, status: 500 }], 5, 10], expect: { before: { requests: 1, errors: 0 }, after: { requests: 5, errors: 5 }, verdict: 'regression' } },
    ],
    starter: S('deployImpact(records, deployAt, windowMs)'),
    solution: code`
      export function deployImpact(records, deployAt, windowMs) {
        const before = { requests: 0, errors: 0 };
        const after = { requests: 0, errors: 0 };
        for (const r of records) {
          let w = null;
          if (r.at >= deployAt - windowMs && r.at < deployAt) w = before;
          else if (r.at >= deployAt && r.at < deployAt + windowMs) w = after;
          if (!w) continue;
          w.requests += 1;
          if (r.status >= 500) w.errors += 1;
        }
        const rate = (w) => (w.requests ? w.errors / w.requests : 0);
        const verdict = after.errors >= 5 && rate(after) > 2 * rate(before) ? 'regression' : 'ok';
        return { before, after, verdict };
      }
    `,
    hints: ['Use half-open windows so a request at exactly `deployAt` counts as after.', 'A before window with no requests has a rate of 0.'],
    explanation: 'Comparing equal windows on each side of a deploy marker is the simplest automated deploy check. The minimum error count keeps one unlucky error on a quiet service from triggering a rollback.',
    skills: ['deployment', 'observability'],
  }),
  fnEx({
    slug: 'incident-metrics',
    title: 'Incident timing metrics',
    prompt:
      'Export `incidentMetrics(events)` for events `{ at, type }` (ms timestamps, any order) with types `"start"`, `"detected"`, `"mitigated"`, `"resolved"`. Use the earliest event of each type. Return `{ ttdMin, ttmMin, ttrMin }`: minutes from start to detected, mitigated, and resolved, rounded to 1 decimal. Any missing value (including a missing start) is `null`.',
    fn: 'incidentMetrics',
    cases: [
      { args: [[{ at: 3600000, type: 'resolved' }, { at: 0, type: 'start' }, { at: 540000, type: 'detected' }, { at: 900000, type: 'mitigated' }]], expect: { ttdMin: 9, ttmMin: 15, ttrMin: 60 } },
      { args: [[{ at: 60000, type: 'start' }, { at: 150000, type: 'detected' }, { at: 120000, type: 'detected' }]], expect: { ttdMin: 1, ttmMin: null, ttrMin: null } },
      { args: [[{ at: 0, type: 'start' }, { at: 100000, type: 'mitigated' }]], expect: { ttdMin: null, ttmMin: 1.7, ttrMin: null } },
      { args: [[{ at: 5, type: 'detected' }]], expect: { ttdMin: null, ttmMin: null, ttrMin: null } },
    ],
    starter: S('incidentMetrics(events)'),
    solution: code`
      export function incidentMetrics(events) {
        const first = {};
        for (const e of events) if (first[e.type] === undefined || e.at < first[e.type]) first[e.type] = e.at;
        const mins = (type) => (first.start === undefined || first[type] === undefined ? null : Math.round(((first[type] - first.start) / 60000) * 10) / 10);
        return { ttdMin: mins('detected'), ttmMin: mins('mitigated'), ttrMin: mins('resolved') };
      }
    `,
    hints: ['Record the earliest timestamp per type in one pass.', 'Divide by 60000 for minutes, then round to one decimal.'],
    explanation: 'These numbers turn postmortems into trends. A long time to detect points at missing alerts; a long time to mitigate after detection points at slow or scary rollbacks.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'classify-severity',
    title: 'Classify incident severity',
    difficulty: 1,
    prompt:
      'Export `classifySeverity({ errorRate, affectedPct, dataLoss })`. Return `"SEV1"` if there is data loss or at least 50% of users are affected; `"SEV2"` if at least 10% are affected or the error rate is at least 0.05; otherwise `"SEV3"`.',
    fn: 'classifySeverity',
    cases: [
      { args: [{ errorRate: 0.01, affectedPct: 3, dataLoss: true }], expect: 'SEV1' },
      { args: [{ errorRate: 0.3, affectedPct: 60, dataLoss: false }], expect: 'SEV1' },
      { args: [{ errorRate: 0.06, affectedPct: 2, dataLoss: false }], expect: 'SEV2' },
      { args: [{ errorRate: 0.01, affectedPct: 10, dataLoss: false }], expect: 'SEV2' },
      { args: [{ errorRate: 0.01, affectedPct: 4, dataLoss: false }], expect: 'SEV3' },
    ],
    starter: S('classifySeverity({ errorRate, affectedPct, dataLoss })'),
    solution: code`
      export function classifySeverity({ errorRate, affectedPct, dataLoss }) {
        if (dataLoss || affectedPct >= 50) return 'SEV1';
        if (affectedPct >= 10 || errorRate >= 0.05) return 'SEV2';
        return 'SEV3';
      }
    `,
    hints: ['Check the most severe conditions first.'],
    explanation: 'Agreed severity levels decide who gets paged and how fast to communicate. Writing them as rules removes debate in the first minutes, when time matters most.',
    skills: ['reliability'],
  }),
  fnEx({
    slug: 'format-timeline',
    title: 'Build an incident timeline',
    prompt:
      'Export `formatTimeline(events)` for events `{ at, kind, text }` where `at` is a millisecond timestamp. Sort by `at` (keep input order for ties) and format each as `"[HH:MM] kind: text"` using **UTC** time.',
    fn: 'formatTimeline',
    cases: [
      { args: [[
        { at: Date.UTC(2026, 9, 17, 14, 12), kind: 'alert', text: 'checkout 5xx above 5%' },
        { at: Date.UTC(2026, 9, 17, 14, 0), kind: 'deploy', text: 'v42 to prod' },
        { at: Date.UTC(2026, 9, 17, 14, 19), kind: 'action', text: 'rolled back to v41' },
        { at: Date.UTC(2026, 9, 17, 14, 12), kind: 'page', text: 'on-call paged' },
      ]], expect: ['[14:00] deploy: v42 to prod', '[14:12] alert: checkout 5xx above 5%', '[14:12] page: on-call paged', '[14:19] action: rolled back to v41'] },
      { args: [[{ at: Date.UTC(2026, 0, 1, 3, 5), kind: 'note', text: 'quiet' }]], expect: ['[03:05] note: quiet'] },
      { args: [[]], expect: [] },
    ],
    starter: S('formatTimeline(events)'),
    solution: code`
      export function formatTimeline(events) {
        return events
          .map((e, i) => ({ e, i }))
          .sort((a, b) => a.e.at - b.e.at || a.i - b.i)
          .map(({ e }) => '[' + new Date(e.at).toISOString().slice(11, 16) + '] ' + e.kind + ': ' + e.text);
      }
    `,
    hints: ['`new Date(ms).toISOString()` is always UTC; characters 11 to 16 are `HH:MM`.', 'Array sort is stable in modern JavaScript, but tracking the index makes the tie rule explicit.'],
    explanation: 'A timeline is the backbone of a postmortem: merging deploys, alerts, and actions in one sorted list shows the gaps, such as 12 minutes between the deploy and the first alert. Using UTC avoids confusion when responders are in different time zones.',
    skills: ['observability', 'timestamps'],
  }),
  parsonsEx({
    slug: 'parsons-rollback-decision',
    title: 'Roll back or investigate?',
    prompt: 'Arrange the lines into `respond(incident, deploys)`: if the most recent deploy happened within 30 minutes before the incident started, recommend rolling back to its previous version; otherwise investigate.',
    lines: [
      'function respond(incident, deploys) {',
      '  const last = deploys[deploys.length - 1];',
      '  const sinceDeploy = incident.startedAt - last.at;',
      '  if (sinceDeploy >= 0 && sinceDeploy < 30 * 60 * 1000) {',
      "    return { action: 'rollback', to: last.previous };",
      '  }',
      "  return { action: 'investigate' };",
      '}',
    ],
    distractors: ['  const sinceDeploy = last.at - incident.startedAt;'],
    hints: ['The deploy must come before the incident, so the difference should be positive.'],
    explanation: 'Measuring from the deploy to the incident start gives a positive number when the deploy came first. The 30-minute window is a common heuristic: changes are the most likely cause of new problems. The distractor flips the sign and would never recommend a rollback.',
    skills: ['deployment', 'reliability'],
  }),
  spotEx({
    slug: 'spot-4xx-errors',
    title: 'A healthy canary flagged as broken',
    prompt: 'The canary analysis rolled back a release whose server never failed. Logs show the canary got a burst of `404` responses from a crawler requesting old URLs, and zero `5xx`. Click the line that causes the false alarm.',
    code: code`
      function errorRate(records) {
        let errors = 0;
        for (const r of records) {
          if (r.status >= 400) errors++;
        }
        return records.length ? errors / records.length : 0;
      }`,
    bugLines: [4],
    hints: ['Which status codes mean the server failed?'],
    explanation: '4xx codes mean the client sent something wrong or asked for something missing. Counting them as errors lets client behavior roll back healthy releases. Server failures are `status >= 500`.',
    skills: ['debugging', 'observability'],
  }),
  writtenEx({
    slug: 'postmortem-v42',
    title: 'Write a blameless postmortem summary',
    format: 'incident',
    difficulty: 2,
    prompt:
      'Write the summary section of a blameless postmortem for this incident. Evidence:\n\n' +
      '- 14:00 UTC: v42 deployed to production (rolling, 6 instances). It renamed the `orders.note` column to `orders.comment` in the same deploy as the code change.\n' +
      '- 14:02: v41 instances still running begin failing writes with `column "note" does not exist`. Checkout 5xx rises to 9%.\n' +
      '- 14:12: the 5xx alert fires (threshold: 5% for 10 minutes). On-call is paged.\n' +
      '- 14:16: on-call sees errors only on v41 instances, assumes v41 is broken, and speeds up the rollout.\n' +
      '- 14:19: rollout finishes; errors stop. About 1,900 checkouts failed; no data was lost; customers could retry.\n' +
      '- The migration was reviewed and passed CI, which runs only the new version against the new schema.\n\n' +
      'Cover impact, timeline highlights, root cause and contributing factors, what went well, and 3 to 5 action items. Do not name or blame individuals.',
    starter: 'Impact:\n\nTimeline highlights:\n\nRoot cause and contributing factors:\n\nWhat went well:\n\nAction items:\n',
    solution:
      'Impact: from 14:02 to 14:19 UTC (17 minutes), about 1,900 checkout attempts failed with 5xx errors (peak 9%). No data was lost; affected customers could retry.\n\n' +
      'Timeline highlights: 14:00 v42 rollout starts; 14:02 errors begin on v41 instances; 14:12 alert fires and on-call is paged (10 minutes to detect); 14:16 on-call accelerates the rollout; 14:19 rollout completes and errors stop (17 minutes to mitigate).\n\n' +
      'Root cause: the deploy renamed a column in the same step as the code change. During a rolling deploy, v41 and v42 run at the same time, and v41 still wrote to `orders.note`, which no longer existed.\n' +
      'Contributing factors: (1) CI tests only the new version against the new schema, so mixed-version incompatibility is invisible before production. (2) Review guidance does not require expand and contract for renames. (3) The alert needs 10 minutes above 5%, delaying detection. (4) Error dashboards do not show deploy markers, which made v41 look like the broken version.\n\n' +
      'What went well: errors were tagged by version, which quickly located the failing instances; the problem was mitigated without data loss.\n\n' +
      'Action items: (1) Add a CI check that runs the previous release against the migrated schema (owner: platform team). (2) Add a migration lint rule that rejects column renames and drops in the same release as code changes; document expand and contract (owner: data team). (3) Add a faster alert tier, for example 5xx above 5% for 3 minutes on checkout (owner: on-call lead). (4) Overlay deploy markers on error dashboards (owner: observability). (5) Add "consider rollback or rollout direction" guidance to the deploy runbook.',
    rubric: [
      { id: 'impact', label: 'States duration, scope (about 1,900 failed checkouts, 9% peak), and that no data was lost.' },
      { id: 'mixed-version-cause', label: 'Explains the root cause as old and new versions running together against a schema only the new version supports.' },
      { id: 'contributing-factors', label: 'Names system-level contributing factors (CI blind spot, review guidance, alert delay, missing deploy markers) rather than a person\'s mistake.' },
      { id: 'detection-gap', label: 'Quantifies time to detect (about 10 minutes) and time to mitigate (about 17 minutes) from the timeline.' },
      { id: 'action-items', label: 'Lists 3 to 5 concrete, owned action items that would prevent or shorten a repeat (for example a mixed-version CI test, migration lint, faster alert).' },
      { id: 'blameless', label: 'Uses blameless language throughout; the on-call decision at 14:16 is described as reasonable given the information shown.' },
    ],
    hints: ['Ask why the system allowed the problem, not who caused it.', 'Look for the gap between what CI tested and what production ran.'],
    explanation: 'A good postmortem turns one bad afternoon into permanent improvements. The key insight here is that rolling deploys always run two versions at once, so schema changes must be compatible with both. The action items target the system (tests, lint rules, alerts, dashboards), which is what makes them durable.',
    skills: ['deployment', 'observability'],
  }),
  codeEx({
    slug: 'find-bad-deploy',
    title: 'Challenge: find the deploy that caused a spike',
    difficulty: 3,
    prompt:
      'Export `findBadDeploy(deploys, lines, { windowMs, minErrors, factor })`. `deploys` is `[{ version, at }]` with ISO timestamps, in any order. `lines` are logfmt strings; parse them with the rules from `parseLogfmt` and keep only lines that have both `at` (an ISO timestamp) and `status`.\n\n' +
      'Check deploys in time order. For each, count requests and errors (status >= 500) in `[at - windowMs, at)` and `[at, at + windowMs)`. Return the **first** deploy where the after window has at least `minErrors` errors and its error rate is greater than `factor` times the before rate, as `{ version, at, before, after }` with both rates rounded to 4 decimals (`at` exactly as given). Return `null` if none qualifies.',
    starter: S('findBadDeploy(deploys, lines, { windowMs, minErrors, factor })'),
    solution: LOGFMT + '\n\n' + code`
      const round4 = (x) => Math.round(x * 10000) / 10000;

      export function findBadDeploy(deploys, lines, { windowMs, minErrors, factor }) {
        const records = lines
          .map(parseLogfmt)
          .filter((r) => typeof r.at === 'string' && typeof r.status === 'string')
          .map((r) => ({ at: Date.parse(r.at), status: Number(r.status) }));
        const ordered = [...deploys].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
        for (const d of ordered) {
          const t0 = Date.parse(d.at);
          const count = (from, to) => {
            const inWindow = records.filter((r) => r.at >= from && r.at < to);
            return { requests: inWindow.length, errors: inWindow.filter((r) => r.status >= 500).length };
          };
          const before = count(t0 - windowMs, t0);
          const after = count(t0, t0 + windowMs);
          const rb = before.requests ? before.errors / before.requests : 0;
          const ra = after.requests ? after.errors / after.requests : 0;
          if (after.errors >= minErrors && ra > factor * rb) return { version: d.version, at: d.at, before: round4(rb), after: round4(ra) };
        }
        return null;
      }
    `,
    tests: [
      t('finds the deploy followed by a spike', `${has('findBadDeploy')}
        const L = (time, status, extra = '') => 'at=2026-10-17T' + time + 'Z status=' + status + ' ' + extra;
        const lines = [
          L('13:50:00', 200), L('13:52:00', 200), L('13:55:00', 500, 'msg="db timeout"'), L('13:58:00', 200),
          L('14:01:00', 200), L('14:03:00', 200), L('14:06:00', 200),
          'level=info msg="no timestamp here"',
          L('14:31:00', 502), L('14:32:00', 500), L('14:33:00', 200), L('14:35:00', 503, 'msg="upstream \\\\"pay\\\\" failed"'), L('14:38:00', 200),
        ];
        const deploys = [{ version: 'v42', at: '2026-10-17T14:30:00Z' }, { version: 'v41', at: '2026-10-17T14:00:00Z' }];
        assert.deepStrictEqual(mod.findBadDeploy(deploys, lines, { windowMs: 10 * 60000, minErrors: 3, factor: 2 }), { version: 'v42', at: '2026-10-17T14:30:00Z', before: 0, after: 0.6 });
        assert.equal(mod.findBadDeploy(deploys, lines, { windowMs: 10 * 60000, minErrors: 4, factor: 2 }), null, 'only 3 errors after v42');`),
      t('the earliest qualifying deploy wins', `${has('findBadDeploy')}
        const lines = ['at=2026-10-17T09:59:00Z status=200', 'at=2026-10-17T09:59:30Z status=200', 'at=2026-10-17T10:00:10Z status=500', 'at=2026-10-17T10:00:20Z status=500', 'at=2026-10-17T10:00:40Z status=200', 'at=2026-10-17T10:01:10Z status=500', 'at=2026-10-17T10:01:20Z status=500'];
        const deploys = [{ version: 'b', at: '2026-10-17T10:01:00Z' }, { version: 'a', at: '2026-10-17T10:00:00Z' }];
        assert.deepStrictEqual(mod.findBadDeploy(deploys, lines, { windowMs: 60000, minErrors: 2, factor: 1.5 }), { version: 'a', at: '2026-10-17T10:00:00Z', before: 0, after: 0.6667 });`),
      t("deploys out of order, and lines without the fields are ignored", "const L = (at, status) => 'at=' + at + ' status=' + status; const deploys = [{ version: 'v2', at: '2026-01-01T00:10:00Z' }, { version: 'v1', at: '2026-01-01T00:05:00Z' }]; const lines = [L('2026-01-01T00:06:00Z', 200), L('2026-01-01T00:07:00Z', 200), 'msg=noise status=500', L('2026-01-01T00:11:00Z', 500), L('2026-01-01T00:12:00Z', 503), L('2026-01-01T00:09:00Z', 200)]; const opts = { windowMs: 5 * 60000, minErrors: 2, factor: 2 }; assert.deepStrictEqual(mod.findBadDeploy(deploys, lines, opts), { version: 'v2', at: '2026-01-01T00:10:00Z', before: 0, after: 1 }); assert.equal(mod.findBadDeploy(deploys, lines, { ...opts, minErrors: 3 }), null);"),
    ],
    hints: ['Parse every line, keep those with `at` and `status`, and convert them to numbers once.', 'Sort a copy of the deploys by parsed time.', 'Write one `count(from, to)` helper for both windows.'],
    explanation: 'This is automated "what changed?" for incidents: parse structured logs, line them up against deploy markers, and compare equal windows. Requiring a minimum error count and a ratio keeps noise from blaming innocent deploys, and checking in time order points at the change that started the trouble.',
    skills: ['deployment', 'observability'],
  }),
  fnEx({
    slug: 'version-error-report',
    title: 'Rank versions by error rate from raw logs',
    reviewOf: ref(M, 'logs-incidents', 'find-bad-deploy'),
    prompt:
      'Export `versionErrorReport(lines)` for logfmt lines (same parsing rules as `parseLogfmt`). Skip lines missing `version` or `status`. Group by version and return `[{ version, requests, errors, rate }]` (errors: status >= 500, `rate` rounded to 4 decimals), sorted by rate descending, then version ascending.',
    fn: 'versionErrorReport',
    cases: [
      { args: [['status=200 version=v41', 'status=502 version=v42 msg="pay failed"', 'status=200 version=v42', 'msg="boot" version=v42', 'status=500 version=v41', 'status=200 version=v41', 'status=404 version=v41', 'status=503']],
        expect: [{ version: 'v42', requests: 2, errors: 1, rate: 0.5 }, { version: 'v41', requests: 4, errors: 1, rate: 0.25 }] },
      { args: [['status=200 version=b', 'status=200 version=a']], expect: [{ version: 'a', requests: 1, errors: 0, rate: 0 }, { version: 'b', requests: 1, errors: 0, rate: 0 }] },
      { args: [[]], expect: [] },
    ],
    starter: S('versionErrorReport(lines)'),
    solution: LOGFMT + '\n\n' + code`
      export function versionErrorReport(lines) {
        const groups = {};
        for (const line of lines) {
          const r = parseLogfmt(line);
          if (typeof r.version !== 'string' || typeof r.status !== 'string') continue;
          const g = (groups[r.version] ??= { version: r.version, requests: 0, errors: 0, rate: 0 });
          g.requests += 1;
          if (Number(r.status) >= 500) g.errors += 1;
        }
        const out = Object.values(groups);
        for (const g of out) g.rate = Math.round((g.errors / g.requests) * 10000) / 10000;
        return out.sort((a, b) => b.rate - a.rate || (a.version < b.version ? -1 : a.version > b.version ? 1 : 0));
      }
    `,
    hints: ['Reuse your logfmt parser, then group with an object keyed by version.', 'Statuses are strings after parsing; convert before comparing.'],
    explanation: 'The same parse-group-rank pipeline answers many incident questions: which version, which route, which region. Putting the worst offender first is what makes the report useful at 3 a.m.',
    skills: ['observability', 'data-transformation'],
  }),
]);

export default module_(M, 'Feature Flags & Operations', [flags, incidents]);
