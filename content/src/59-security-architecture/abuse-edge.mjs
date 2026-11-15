import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, fromSrc, casesFrom } from './_sec.mjs';

const M = 'abuse-edge';
const MIN = 60000;

// ---------- Lesson 1: account abuse ----------

const RISK_SRC = code`
  export function riskScore(s) {
    let score = 0;
    const reasons = [];
    const add = (points, why) => { score += points; reasons.push(why); };
    if (s.distinctAccountsIp1h >= 20) add(40, 'many accounts from one ip');
    if (s.failedLoginsIp1h >= 10) add(20, 'many failures from one ip');
    if (s.newDevice) add(15, 'new device');
    if (s.impossibleTravel) add(30, 'impossible travel');
    if (s.ipReputation === 'bad') add(25, 'bad ip reputation');
    else if (s.ipReputation === 'unknown') add(5, 'unknown ip reputation');
    if (s.breachedPassword) add(20, 'breached password');
    return { score: Math.min(100, score), reasons };
  }
`;
const riskRef = fromSrc(RISK_SRC, 'riskScore');

const FRICTION_SRC = code`
  export function frictionFor(score, { mfaEnrolled, trustedDevice }) {
    const s = trustedDevice ? score - 20 : score;
    if (s < 30) return 'allow';
    if (s < 60) return 'captcha';
    if (s < 85) return mfaEnrolled ? 'mfa' : 'email-verify';
    return 'block';
  }
`;
const frictionRef = fromSrc(FRICTION_SRC, 'frictionFor');

const STUFF_SRC = code`
  export function stuffingDetector(attempts, { windowMs, minAccounts, minFailures }) {
    const failures = attempts.filter((a) => !a.ok);
    const ips = new Set();
    const accounts = new Set();
    for (const a of failures) {
      const inWindow = failures.filter((b) => b.t >= a.t && b.t < a.t + windowMs);
      const fromIp = inWindow.filter((b) => b.ip === a.ip);
      if (new Set(fromIp.map((b) => b.account)).size >= minAccounts) ips.add(a.ip);
      if (inWindow.filter((b) => b.account === a.account).length >= minFailures) accounts.add(a.account);
    }
    return { stuffingIps: [...ips].sort(), bruteForcedAccounts: [...accounts].sort() };
  }
`;
const stuffRef = fromSrc(STUFF_SRC, 'stuffingDetector');

function attemptLog() {
  const log = [];
  // A stuffing run: one IP, 12 different accounts in 6 minutes, all failing.
  for (let i = 0; i < 12; i++) log.push({ t: i * 30000, ip: '203.0.113.7', account: 'user' + i + '@mail.test', ok: false });
  // A distributed brute force on one account from 6 IPs.
  for (let i = 0; i < 12; i++) log.push({ t: 60000 + i * 40000, ip: '198.51.100.' + (i % 6), account: 'ceo@corp.test', ok: false });
  // A slow stuffer: 10 accounts spread over 3 hours.
  for (let i = 0; i < 10; i++) log.push({ t: i * 20 * MIN, ip: '192.0.2.50', account: 'slow' + i + '@mail.test', ok: false });
  // A real user mistyping a few times, then succeeding.
  log.push({ t: 100000, ip: '192.0.2.10', account: 'ana@mail.test', ok: false });
  log.push({ t: 110000, ip: '192.0.2.10', account: 'ana@mail.test', ok: false });
  log.push({ t: 120000, ip: '192.0.2.10', account: 'ana@mail.test', ok: true });
  return log.sort((a, b) => a.t - b.t);
}

const EVAL_SRC = code`
  export function evaluateLogins(attempts, { score, friction, reputation, mfa }) {
    const HOUR = 3600000;
    const history = [];
    const devices = new Map();
    const outcomes = [];
    let takeovers = 0;
    let legitChallenged = 0;
    for (const a of attempts) {
      const recent = history.filter((h) => h.ip === a.ip && h.t > a.t - HOUR);
      const known = devices.get(a.account) ?? new Set();
      const newDevice = !known.has(a.device);
      const { score: s } = score({
        failedLoginsIp1h: recent.filter((h) => h.outcome !== 'success').length,
        distinctAccountsIp1h: new Set(recent.map((h) => h.account)).size,
        newDevice,
        impossibleTravel: false,
        ipReputation: reputation[a.ip] ?? 'unknown',
        breachedPassword: false,
      });
      const level = friction(s, { mfaEnrolled: mfa.includes(a.account), trustedDevice: !newDevice });
      let outcome;
      if (level === 'block' || (level !== 'allow' && a.bot)) outcome = 'blocked';
      else outcome = a.passwordOk ? 'success' : 'failed';
      if (outcome === 'success') {
        known.add(a.device);
        devices.set(a.account, known);
        if (a.bot) takeovers++;
      }
      if (!a.bot && level !== 'allow') legitChallenged++;
      history.push({ t: a.t, ip: a.ip, account: a.account, outcome });
      outcomes.push({ friction: level, outcome });
    }
    return { outcomes, takeovers, legitChallenged };
  }
`;
const evalRef = fromSrc(EVAL_SRC, 'evaluateLogins');

function loginScenario(correctAt) {
  const list = [
    { t: 0, ip: '192.0.2.10', account: 'ana', device: 'd-ana', passwordOk: true, bot: false },
    { t: 1000, ip: '203.0.113.99', account: 'ben', device: 'd-ben-new', passwordOk: true, bot: false },
  ];
  for (let i = 0; i < 24; i++) {
    list.push({ t: 5000 + i * 1000, ip: '198.51.100.9', account: 'victim' + i, device: 'bot-' + i, passwordOk: i === correctAt, bot: true });
  }
  list.push({ t: 40000, ip: '192.0.2.10', account: 'ana', device: 'd-ana', passwordOk: true, bot: false });
  return list;
}
const REPUTATION = { '192.0.2.10': 'good', '203.0.113.99': 'bad' };

const accountAbuse = lesson('account-abuse', 'Credential stuffing, scraping, and progressive friction', `
## Abuse is a product problem with a security answer

Login and signup pages are attacked at scale by automated traffic. Interviewers ask about it as **"How do you stop credential stuffing?"** or **"Scrapers are hammering our catalog."** The defensive design has three parts: **signals**, a **score**, and **progressive friction**.

**Recognize the pattern.** *Credential stuffing* replays username and password pairs leaked from other sites: many accounts, one or two tries each, often from one IP or spread across a botnet. *Brute force* hammers one account with many passwords. *Scraping* is many cheap reads. Each leaves a different signature, so a single per-IP counter (the rate limiter from course 30, System Design Case Studies) is not enough on its own.

**Combine signals.** Per IP (failures and distinct accounts in the last hour, reputation), per account (failures across IPs), per device (seen before for this account?), and per credential (is the password in a known-breached list?). Score them together.

**Respond in proportion.** Low risk: allow. Medium: a challenge such as a CAPTCHA. High: step-up verification (MFA if enrolled, otherwise an emailed code). Very high: block. Real users on a trusted device rarely see friction; bots pay more as their signals pile up.

Two design choices matter in follow-ups. **Do not hard-lock accounts** after N failures: that lets an attacker lock out any user they can name. Slow down and challenge instead. And keep responses **uniform** so the login and reset forms do not reveal which emails have accounts; course 38 (Authentication Flows, the uniform-error and reset-unknown-email drills) covers that, so this lesson only cites it.

> **How this comes up in the interview**
> - "How do you stop credential stuffing?" Multiple signals, a score, progressive friction, breached-password checks, MFA.
> - "Won't that annoy real users?" Trusted devices lower the score; friction rises gradually.
> - "How do you know it's working?" Watch login success rate, challenge pass rates, and takeovers reported.

### Worked example: score, then pick the friction

\`\`\`js
function frictionFor(score, { mfaEnrolled, trustedDevice }) {
  const s = trustedDevice ? score - 20 : score;      // known device: benefit of the doubt
  if (s < 30) return 'allow';
  if (s < 60) return 'captcha';                      // cheap for humans, costly for bots
  if (s < 85) return mfaEnrolled ? 'mfa' : 'email-verify';
  return 'block';
}
\`\`\`

Line by line: a device that has logged in successfully before lowers the score; then thresholds map the score to a ladder of responses, cheapest first. A new device from an unknown network scores about 20 and is allowed; the same attempt from an address that already failed on 20 different accounts in the hour scores 80 and must verify. The weights and thresholds here are a **toy model** to make the mechanism concrete; real systems tune them on data. All times in these drills are injected numbers.

### Common mistakes

- One global rate limit per IP: botnets rotate IPs, and office networks share one.
- Account lockout as the main defense, which turns your security feature into a denial-of-service tool.
- Blocking silently with no way to measure false positives.
- Treating abuse as purely an infrastructure problem; the response (challenge versus block) is a product decision.
`, [
  quiz({
    slug: 'quiz-stuffing-signature',
    prompt: 'Which pattern in the login logs most strongly suggests credential stuffing rather than a forgotten password?',
    options: [
      'One IP fails on 40 different accounts in ten minutes, one try each',
      'One account fails four times from the owner\'s usual laptop, then succeeds',
      'One account succeeds from two devices on the same day',
      'Login traffic doubles at 9:00 on a Monday',
    ],
    answer: 0,
    hints: ['Stuffing replays many leaked pairs, a few tries per account.'],
    explanation: 'Many distinct accounts from one source with very few tries each is the stuffing signature. A user retrying their own password, logging in from two devices, or a Monday peak are normal behavior that a good detector must not punish.',
    skills: ['authentication', 'rate-limiting'],
  }),
  flashcard({
    slug: 'card-friction-ladder',
    front: 'What is progressive friction, and why prefer it to account lockout?',
    back: 'Responses that grow with risk: **allow -> CAPTCHA -> step-up (MFA or emailed code) -> block**. Lockout after N failures lets anyone lock out a known user; friction slows bots while real users with a trusted device pass.',
    explanation: 'The ladder makes attacks expensive without turning the defense into a denial-of-service tool.',
  }),
  stepsEx({
    slug: 'worked-stuffing-defense',
    title: 'Stopping credential stuffing',
    prompt: 'Interviewer: **"We see waves of failed logins from rotating IPs. How do you stop credential stuffing without locking out real users?"**',
    steps: [
      { text: 'Name the pattern first: leaked username and password pairs replayed across many accounts, a few tries each, from rotating IPs. A per-account lockout would mostly hurt the victims.',
        question: 'Which signal is most specific to stuffing?', options: ['Many distinct accounts failing from one source in a short window', 'Total login volume per day', 'The user\'s browser language and time zone, compared with their last login'], answer: 0 },
      { text: 'Collect signals per IP (distinct accounts and failures in the last hour, reputation), per account (failures across IPs), per device (seen before?), and per credential (known-breached password). Score them together.',
        question: 'A login from a known device, good network, correct password. What should happen?', options: ['Allow with no friction', 'Always require a CAPTCHA', 'Block until support confirms'], answer: 0 },
      { text: 'Map the score to friction: allow, CAPTCHA, step-up verification, block. Known devices get a discount, so real users rarely notice. Bots hit CAPTCHAs and step-up checks they cannot pass, which makes each attempt expensive.',
        question: 'What protects an account whose password really did leak?', options: ['MFA, plus a breached-password check that forces a reset', 'A longer CAPTCHA', 'Rate limiting alone'], answer: 0 },
      { text: 'Close with measurement: "I would track login success rate, challenge pass rates by cohort, and reported takeovers, and alert when the failure ratio from new devices spikes." Defense without a feedback loop silently drifts into either letting bots through or punishing users.' },
    ],
    hints: ['Pattern, signals, friction, then measurement.'],
    explanation: 'The answer avoids lockout, layers several independent signals, protects leaked accounts with MFA and breached-password checks, and ends with how you would know it works.',
    skills: ['authentication', 'rate-limiting'],
  }),
  fnEx({
    slug: 'risk-score',
    title: 'Score a login attempt',
    prompt: 'Export `riskScore(signals)` with this toy model. Add points in this order, recording each reason:\n\n' +
      '- `distinctAccountsIp1h >= 20`: +40 `\'many accounts from one ip\'`\n' +
      '- `failedLoginsIp1h >= 10`: +20 `\'many failures from one ip\'`\n' +
      '- `newDevice`: +15 `\'new device\'`\n' +
      '- `impossibleTravel`: +30 `\'impossible travel\'`\n' +
      '- `ipReputation` `\'bad\'`: +25 `\'bad ip reputation\'`; `\'unknown\'`: +5 `\'unknown ip reputation\'`\n' +
      '- `breachedPassword`: +20 `\'breached password\'`\n\n' +
      'Return `{ score, reasons }` with the score capped at 100.',
    fn: 'riskScore',
    cases: casesFrom(riskRef, [
      [{ distinctAccountsIp1h: 0, failedLoginsIp1h: 0, newDevice: false, impossibleTravel: false, ipReputation: 'good', breachedPassword: false }],
      [{ distinctAccountsIp1h: 1, failedLoginsIp1h: 0, newDevice: true, impossibleTravel: false, ipReputation: 'unknown', breachedPassword: false }],
      [{ distinctAccountsIp1h: 25, failedLoginsIp1h: 24, newDevice: true, impossibleTravel: false, ipReputation: 'unknown', breachedPassword: false }],
      [{ distinctAccountsIp1h: 40, failedLoginsIp1h: 40, newDevice: true, impossibleTravel: true, ipReputation: 'bad', breachedPassword: true }],
    ]),
    starter: S('riskScore(signals)'),
    solution: RISK_SRC,
    hints: ['A small `add(points, reason)` helper keeps the score and reasons in step.'],
    explanation: 'The reasons matter as much as the number: they are what you log, show to the support team, and use to tune the model. A stuffing source quickly stacks the IP signals, while a real user on a new phone scores only 20.',
    skills: ['authentication', 'rate-limiting'],
  }),
  fnEx({
    slug: 'friction-for',
    title: 'Choose the friction',
    prompt: 'Export `frictionFor(score, { mfaEnrolled, trustedDevice })`. A trusted device subtracts 20 from the score first. Then: below 30 `\'allow\'`; below 60 `\'captcha\'`; below 85 `\'mfa\'` if enrolled else `\'email-verify\'`; otherwise `\'block\'`.',
    fn: 'frictionFor',
    cases: casesFrom(frictionRef, [
      [20, { mfaEnrolled: false, trustedDevice: false }],
      [40, { mfaEnrolled: false, trustedDevice: true }],
      [45, { mfaEnrolled: true, trustedDevice: false }],
      [80, { mfaEnrolled: true, trustedDevice: false }],
      [80, { mfaEnrolled: false, trustedDevice: false }],
      [100, { mfaEnrolled: true, trustedDevice: true }],
      [95, { mfaEnrolled: true, trustedDevice: false }],
    ]),
    starter: S('frictionFor(score, { mfaEnrolled, trustedDevice })'),
    solution: FRICTION_SRC,
    hints: ['Adjust the score once, then check thresholds from lowest to highest.', "`s = trustedDevice ? score - 20 : score`; then `s < 30` allows, `s < 60` is a captcha, `s < 85` is `mfa` when enrolled or `email-verify` otherwise, and anything higher blocks."],
    explanation: 'Thresholds checked in ascending order make the ladder explicit. The step-up level adapts to what the user can do: enrolled users get MFA, others get an emailed code. A trusted device at score 100 still verifies rather than being blocked, which avoids locking out a real user whose network looks suspicious.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'stuffing-detector',
    title: 'Stuffing versus brute force',
    prompt: 'Export `stuffingDetector(attempts, { windowMs, minAccounts, minFailures })`. Attempts are `{ t, ip, account, ok }`. Consider only failures (`ok: false`). A window is any interval `[t, t + windowMs)` that starts at a failure\'s time.\n\n' +
      '- An IP is a **stuffing** source if some window holds failures from that IP on at least `minAccounts` **distinct** accounts.\n' +
      '- An account is **brute-forced** if some window holds at least `minFailures` failures on that account, from any IPs.\n\n' +
      'Return `{ stuffingIps, bruteForcedAccounts }`, both sorted.',
    fn: 'stuffingDetector',
    cases: casesFrom(stuffRef, [
      [attemptLog(), { windowMs: 15 * MIN, minAccounts: 10, minFailures: 10 }],
      [attemptLog(), { windowMs: 4 * 60 * MIN, minAccounts: 10, minFailures: 2 }],
      [[{ t: 0, ip: 'x', account: 'a', ok: true }], { windowMs: 1000, minAccounts: 1, minFailures: 1 }],
    ]),
    starter: S('stuffingDetector(attempts, { windowMs, minAccounts, minFailures })'),
    solution: STUFF_SRC,
    hints: ['For each failure, collect the failures in the window that starts at it.', 'Stuffing counts distinct accounts per IP; brute force counts failures per account.'],
    explanation: 'The two attacks look different: stuffing spreads across accounts from a source, brute force concentrates on one account across sources, so they need different keys. With a 15-minute window the slow stuffer (one account every 20 minutes) slips under; widening the window catches it but also starts flagging Ana\'s two typos as brute force once the threshold is low, which is the precision trade-off you should mention.',
    skills: ['rate-limiting', 'problem-solving'],
    reviewOf: ref(M, 'account-abuse', 'evaluate-logins'),
  }),
  outputEx({
    slug: 'output-risk-trace',
    title: 'Three logins, three responses',
    code: code`
      function score(s) {
        let n = 0;
        if (s.accounts >= 20) n += 40;
        if (s.failures >= 10) n += 20;
        if (s.newDevice) n += 15;
        if (s.rep === 'bad') n += 25; else if (s.rep === 'unknown') n += 5;
        return Math.min(100, n);
      }
      function friction(n, trusted) {
        const s = trusted ? n - 20 : n;
        return s < 30 ? 'allow' : s < 60 ? 'captcha' : s < 85 ? 'verify' : 'block';
      }
      const logins = [
        ['new phone, home wifi', { accounts: 1, failures: 0, newDevice: true, rep: 'unknown' }, false],
        ['laptop on hotel vpn', { accounts: 1, failures: 1, newDevice: false, rep: 'bad' }, true],
        ['stuffing source', { accounts: 30, failures: 28, newDevice: true, rep: 'unknown' }, false],
      ];
      for (const [label, s, trusted] of logins) console.log(label + ': ' + score(s) + ' -> ' + friction(score(s), trusted));`,
    hints: ['Add the points, then subtract 20 for a trusted device before the thresholds.'],
    explanation: 'The new phone scores 20 and is allowed. The trusted laptop on a bad-reputation VPN scores 25, minus 20 for the known device, so it is allowed too. The stuffing source stacks 40 + 20 + 15 + 5 = 80 and must verify, which a bot cannot do.',
  }),
  parsonsEx({
    slug: 'parsons-friction',
    title: 'The friction ladder',
    prompt: 'Arrange the lines into `frictionFor(score, { mfaEnrolled, trustedDevice })`.',
    lines: [
      'function frictionFor(score, { mfaEnrolled, trustedDevice }) {',
      '  const s = trustedDevice ? score - 20 : score;',
      "  if (s < 30) return 'allow';",
      "  if (s < 60) return 'captcha';",
      "  if (s < 85) return mfaEnrolled ? 'mfa' : 'email-verify';",
      "  return 'block';",
      '}',
    ],
    distractors: ["  const s = trustedDevice ? score + 20 : score;"],
    hints: ['Thresholds must be checked from the lowest up.'],
    explanation: 'The adjusted score is computed once, then each threshold only applies if the lower ones did not. Reordering the checks would send low-risk users to CAPTCHAs. The distractor punishes trusted devices instead of rewarding them.',
    skills: ['authentication'],
  }),
  spotEx({
    slug: 'spot-stuffing-count',
    title: 'A user flagged as an attacker',
    prompt: 'Ana mistypes her password 12 times in five minutes from her home IP. The detector reports her IP as a **stuffing** source, although she only ever tried her own account. Click the buggy line.',
    code: code`
      function stuffingIps(failures, windowMs, minAccounts) {
        const flagged = new Set();
        for (const a of failures) {
          const fromIp = failures.filter((b) => b.ip === a.ip && b.t >= a.t && b.t < a.t + windowMs);
          const accounts = fromIp.map((b) => b.account);
          if (accounts.length >= minAccounts) flagged.add(a.ip);
        }
        return [...flagged].sort();
      }`,
    bugLines: [5],
    hints: ['What makes stuffing different from one person retrying?'],
    explanation: 'Line 5 collects the account of every failure, duplicates included, so 12 failures on one account count as 12 accounts. Stuffing is about **distinct** accounts: `new Set(fromIp.map((b) => b.account))` and then its `size`. The bug is caused on line 5 and only surfaces in the comparison on line 6.',
    skills: ['debugging', 'rate-limiting'],
  }),
  matchEx({
    slug: 'match-abuse-signal',
    title: 'Abuse pattern to its signal',
    prompt: 'Match each abuse pattern with the signal that best reveals it.',
    pairs: [
      ['Credential stuffing', 'Many distinct accounts failing from one source'],
      ['Distributed brute force', 'Many failures on one account across IPs'],
      ['Account takeover with a leaked password', 'Success from a new device and unusual location'],
      ['Catalog scraping', 'Sequential reads far above human browsing speed'],
      ['Fake signups', 'Many new accounts sharing a device or payment fingerprint'],
    ],
    hints: ['Each attack aggregates over a different key.'],
    explanation: 'Picking the right aggregation key is most of abuse detection: by source, by account, by device, by session behavior, or by shared fingerprint. Naming the key is a quick way to show you understand the attack.',
  }),
  fillEx({
    slug: 'fill-abuse-terms',
    title: 'Abuse defense vocabulary',
    mode: 'text',
    prompt: 'Fill each blank with the missing word.',
    template: 'Locking accounts after N failures lets an attacker ___ out real users. Checking new passwords against known ___ password lists protects reused credentials. A device that logged in before is ___ and gets less friction.',
    blanks: [['lock'], ['breached', 'leaked', 'compromised'], ['trusted', 'known', 'recognized']],
    hints: ['Lockout, breached lists, and device trust.'],
    explanation: 'These three ideas carry most stuffing defenses: avoid lockout as a weapon, stop reused leaked passwords at the door, and spend friction on unfamiliar devices rather than everyone.',
    skills: ['authentication'],
  }),
  writtenEx({
    slug: 'written-scrapers',
    title: 'Mock answer: scrapers on the public catalog',
    difficulty: 2,
    prompt: 'Interviewer: **"Our public product catalog and pricing pages are being scraped hard: about 40% of traffic, and it is driving up database load. We still want search engines and real shoppers. What do you do?"** Write your spoken answer (6 to 10 sentences). Keep it defensive: detection, mitigation, and how you would measure the result.',
    starter: 'First, protect the backend:\n\nDetect and classify the traffic:\n\nRespond in proportion:\n\nMeasure:\n',
    solution:
      'First I would take the load off the database regardless of who is asking: catalog and price pages are cacheable, so they go behind a CDN with short TTLs, which makes scraping cheap for us even before we stop it. Then I would classify traffic: verified search engine crawlers (checked by reverse DNS, not by user agent), real shoppers, and automated clients that read far faster than any human, walk ids sequentially, or never load images and scripts. For the automated clients I would apply progressive friction rather than a hard block: per-client rate limits keyed by IP plus a device or session fingerprint, then challenges at the edge for high scores, and blocks for clear abuse. If pricing data is the real target, I would consider whether a partner API with keys and quotas gives legitimate aggregators a better path. I would avoid breaking real users on shared networks such as offices and mobile carriers, so limits are generous per IP and tighter per session. To measure, I would watch the share of traffic classified as automated, database load, cache hit ratio, and challenge rates for logged-in shoppers, which should stay near zero. Scraping cannot be eliminated for public data, so the goal is making it expensive and keeping it from hurting availability.',
    rubric: [
      { id: 'mid-cache-first', label: 'Mid bar: removes the backend impact first (CDN or caching) independent of blocking.' },
      { id: 'mid-classify', label: 'Mid bar: distinguishes verified crawlers, real users, and automated clients with concrete signals.' },
      { id: 'mid-proportional', label: 'Mid bar: uses rate limits and challenges in proportion instead of one global block.' },
      { id: 'mid-measure', label: 'Mid bar: names metrics to confirm the effect.' },
      { id: 'senior-shared-networks', label: 'Senior bar: protects users behind shared IPs (offices, mobile carriers) with session-level keys.' },
      { id: 'senior-product-path', label: 'Senior bar: offers a legitimate channel (partner API with quotas) and admits public data cannot be fully protected.' },
    ],
    hints: ['Make it cheap, classify, respond in proportion, measure.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior move is recognizing the business side: some scrapers are customers you have not served, and public data is a cost to manage, not a secret to guard.',
    skills: ['rate-limiting', 'caching'],
  }),
  codeEx({
    slug: 'evaluate-logins',
    title: 'Challenge: simulate login defenses over time',
    difficulty: 3,
    prompt:
      'Export `evaluateLogins(attempts, { score, friction, reputation, mfa })`. `score(signals)` and `friction(score, { mfaEnrolled, trustedDevice })` are injected (the tests pass the lesson\'s `riskScore` and `frictionFor`); `reputation` maps IPs to `\'good\' | \'bad\'` (missing means `\'unknown\'`); `mfa` lists accounts with MFA. Attempts are `{ t, ip, account, device, passwordOk, bot }` in time order. For each attempt:\n\n' +
      '1. From **earlier** attempts with the same IP and `t > now - 3600000`: `failedLoginsIp1h` = how many had an outcome other than `\'success\'`; `distinctAccountsIp1h` = how many distinct accounts they tried.\n' +
      '2. `newDevice` is true unless this device had an earlier `\'success\'` on this account. `impossibleTravel` and `breachedPassword` are false.\n' +
      '3. `level = friction(score(signals).score, { mfaEnrolled, trustedDevice: !newDevice })`.\n' +
      '4. Outcome: `\'blocked\'` if the level is `\'block\'`, or if it is any challenge and `bot` is true (bots fail challenges). Otherwise `\'success\'` if `passwordOk`, else `\'failed\'`.\n\n' +
      'Return `{ outcomes, takeovers, legitChallenged }`: one `{ friction, outcome }` per attempt, the number of successful bot logins, and the number of non-bot attempts that met any friction.',
    starter: S('evaluateLogins(attempts, { score, friction, reputation, mfa })'),
    solution: EVAL_SRC,
    tests: [
      t('a stuffing run against a mixed population', `${has('evaluateLogins')}
        ${RISK_SRC.replace('export function', 'function')}
        ${FRICTION_SRC.replace('export function', 'function')}
        const attempts = ${JSON.stringify(loginScenario(20))};
        const r = mod.evaluateLogins(attempts, { score: riskScore, friction: frictionFor, reputation: ${JSON.stringify(REPUTATION)}, mfa: ['ben'] });
        assert.deepStrictEqual(r, ${JSON.stringify(evalRef(loginScenario(20), { score: riskRef, friction: frictionRef, reputation: REPUTATION, mfa: ['ben'] }))});`),
      t('an early correct password slips through', `${has('evaluateLogins')}
        ${RISK_SRC.replace('export function', 'function')}
        ${FRICTION_SRC.replace('export function', 'function')}
        const attempts = ${JSON.stringify(loginScenario(2))};
        const r = mod.evaluateLogins(attempts, { score: riskScore, friction: frictionFor, reputation: ${JSON.stringify(REPUTATION)}, mfa: ['ben'] });
        assert.equal(r.takeovers, 1);
        assert.deepStrictEqual(r.outcomes[4], { friction: 'allow', outcome: 'success' });`),
      t('the one-hour window expires and devices become trusted', `${has('evaluateLogins')}
        ${RISK_SRC.replace('export function', 'function')}
        ${FRICTION_SRC.replace('export function', 'function')}
        const HOUR = 3600000;
        const attempts = [];
        for (let i = 0; i < 10; i++) attempts.push({ t: i, ip: 'ip1', account: 'u' + i, device: 'x', passwordOk: false, bot: false });
        attempts.push({ t: 100, ip: 'ip1', account: 'kim', device: 'k1', passwordOk: true, bot: false });
        attempts.push({ t: HOUR + 200, ip: 'ip1', account: 'kim', device: 'k1', passwordOk: true, bot: false });
        attempts.push({ t: HOUR + 300, ip: 'bad-ip', account: 'kim', device: 'k1', passwordOk: true, bot: false });
        const r = mod.evaluateLogins(attempts, { score: riskScore, friction: frictionFor, reputation: { 'bad-ip': 'bad' }, mfa: [] });
        assert.deepStrictEqual(r.outcomes.slice(10), [
          { friction: 'captcha', outcome: 'success' },
          { friction: 'allow', outcome: 'success' },
          { friction: 'allow', outcome: 'success' },
        ]);
        assert.equal(r.legitChallenged, 1);`),
    ],
    hints: ['Keep a history of `{ t, ip, account, outcome }` and filter it for each attempt.', 'Track successful devices per account in a Map of Sets.', 'Compute the outcome before appending the attempt to the history.'],
    explanation: 'Running the defense over time shows its real behavior: the first stuffing attempts look like ordinary new-device logins and are allowed, so a correct leaked password early in the run becomes a takeover, while the same password twenty attempts in is blocked. That is the argument for adding MFA and breached-password checks rather than relying on velocity signals alone, and for measuring how many legitimate users the defense challenges.',
    skills: ['authentication', 'rate-limiting'],
  }),
]);

// ---------- Lesson 2: SSRF ----------

const CIDR_SRC = code`
  export function cidrContains(cidr, ip) {
    const toInt = (s) => s.split('.').reduce((n, part) => n * 256 + Number(part), 0);
    const [base, bitsText] = cidr.split('/');
    const bits = Number(bitsText);
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return ((toInt(ip) & mask) >>> 0) === ((toInt(base) & mask) >>> 0);
  }
`;
const cidrRef = fromSrc(CIDR_SRC, 'cidrContains');

const PRIVATE_SRC = code`
  const V4_BLOCKED = ['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16',
    '172.16.0.0/12', '192.168.0.0/16', '224.0.0.0/4', '240.0.0.0/4'];

  function parseV4(s) {
    const parts = s.split('.');
    if (parts.length !== 4) return null;
    let n = 0;
    for (const p of parts) {
      if (!/^[0-9]{1,3}$/.test(p) || (p.length > 1 && p[0] === '0') || Number(p) > 255) return null;
      n = n * 256 + Number(p);
    }
    return n;
  }

  function inCidr(n, cidr) {
    const [base, bits] = cidr.split('/');
    const mask = Number(bits) === 0 ? 0 : (0xffffffff << (32 - Number(bits))) >>> 0;
    return ((n & mask) >>> 0) === ((parseV4(base) & mask) >>> 0);
  }

  export function isPrivateIp(ip) {
    const s = ip.toLowerCase();
    if (s.includes(':')) {
      if (s === '::1') return true;
      if (s.startsWith('::ffff:')) return isPrivateIp(s.slice(7));
      if (s.startsWith('::')) return true;
      const head = s.split(':')[0];
      if (!/^[0-9a-f]{1,4}$/.test(head)) return true;
      const first = parseInt(head, 16);
      if ((first & 0xfe00) === 0xfc00) return true;
      if ((first & 0xffc0) === 0xfe80) return true;
      return false;
    }
    const n = parseV4(s);
    if (n === null) return true;
    return V4_BLOCKED.some((c) => inCidr(n, c));
  }
`;
const privateRef = fromSrc(PRIVATE_SRC, 'isPrivateIp');
const IP_CASES = ['8.8.8.8', '10.1.2.3', '172.16.0.1', '172.31.255.255', '172.32.0.1', '192.168.10.5', '169.254.169.254', '127.0.0.1', '100.64.1.1', '100.128.0.1',
  '0.0.0.0', '224.0.0.251', '255.255.255.255', '93.184.216.34', '010.0.0.1', '1.2.3', '2130706433', '256.1.1.1', '::1', '::ffff:10.0.0.5', '::ffff:93.184.216.34',
  'fd12:3456::1', 'fc00::1', 'fe80::1', 'FEBF::1', 'fe80::1%eth0', '2001:db8::1', '2606:4700::1111', '::', 'zzzz::1'];

const ALLOWED_SRC = code`
  export function allowedTarget(rawUrl, resolvedIps, policy, isPrivate) {
    let url;
    try {
      url = new URL(rawUrl);
    } catch {
      return { ok: false, reason: 'invalid url' };
    }
    const schemes = policy.allowHttp ? ['https:', 'http:'] : ['https:'];
    if (!schemes.includes(url.protocol)) return { ok: false, reason: 'scheme' };
    if (url.username || url.password) return { ok: false, reason: 'credentials' };
    const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80;
    if (!policy.ports.includes(port)) return { ok: false, reason: 'port' };
    const host = url.hostname.toLowerCase();
    if ((policy.denyHosts ?? []).some((h) => host === h || host.endsWith('.' + h))) return { ok: false, reason: 'host' };
    if (!resolvedIps.length) return { ok: false, reason: 'dns' };
    if (resolvedIps.some((ip) => isPrivate(ip))) return { ok: false, reason: 'private ip' };
    return { ok: true };
  }
`;

const FOLLOW_SRC = code`
  export function followRedirects(startUrl, { resolve, fetchHop, check, maxRedirects }) {
    let current = startUrl;
    for (let hops = 0; ; hops++) {
      let host;
      try {
        host = new URL(current).hostname;
      } catch {
        return { ok: false, reason: 'invalid url', url: current, hops };
      }
      const ips = resolve(host);
      const verdict = check(current, ips);
      if (!verdict.ok) return { ok: false, reason: verdict.reason, url: current, hops };
      const res = fetchHop(current, ips[0]);
      if ([301, 302, 303, 307, 308].includes(res.status) && res.location) {
        if (hops === maxRedirects) return { ok: false, reason: 'too many redirects', url: current, hops };
        current = new URL(res.location, current).href;
        continue;
      }
      return { ok: true, status: res.status, body: res.body ?? null, url: current, hops };
    }
  }
`;

// Test prelude for followRedirects: reference checker built from the lesson's own drills.
const CHECK_PRELUDE = PRIVATE_SRC.replace('export function', 'function') + '\n' + ALLOWED_SRC.replace('export function', 'function') + '\n' +
  "const policy = { allowHttp: true, ports: [80, 443], denyHosts: ['localhost', 'internal.example.com'] };\n" +
  'const check = (u, ips) => allowedTarget(u, ips, policy, isPrivateIp);\n';

const ssrf = lesson('ssrf', 'User-supplied URLs: SSRF and egress control', `
## When your server fetches a URL someone else chose

Many product features make your servers fetch a URL a user supplied: **webhook** targets, **link previews**, "import image from URL", PDF or HTML rendering that loads embedded images, and integration discovery URLs. Each is a **server-side request forgery (SSRF)** risk: the request leaves from *inside* your network, so it can reach things the user never could. The classic targets are the cloud **instance metadata endpoint** (\`169.254.169.254\`, which can hand out credentials), internal admin panels, and databases on private addresses. Course 54's practice lab touched this in its link-preview worked example; this lesson builds the defenses.

The design answer is **layers**, strongest first:

1. **Network isolation.** Run fetchers in a network segment that cannot reach internal services, and send their traffic through an **egress proxy** that enforces the rules. If application checks have a bug, the network still says no.
2. **Application checks, at fetch time.** Parse the URL; allow only \`https\` (maybe \`http\`) and expected ports; reject credentials in the URL; resolve DNS and reject the request if **any** resolved address is private; **connect to the address you checked** (otherwise DNS can change between check and connect, called DNS rebinding); re-run every check on **every redirect** and cap the redirect count; cap response size and time.
3. **Platform hardening.** Metadata services that require a session token, least-privilege instance credentials, and isolated workers for parsing untrusted files (images, PDFs, HTML) with no internal network access at all.

Validating a webhook URL once when the customer registers it is not enough: the name can point somewhere else tomorrow. Check at delivery time.

> **How this comes up in the interview**
> - "Users can supply a webhook URL. What could go wrong?" Name SSRF, the metadata endpoint, and the layered defense.
> - "Isn't a blocklist of private IPs enough?" No: redirects, rebinding, odd IP encodings, and IPv6 forms; the network layer is the real backstop.
> - "How do you process uploaded images safely?" An isolated worker with limits, no internal network, and its own credentials.

### Worked example: is this address inside a range?

\`\`\`js
function cidrContains(cidr, ip) {
  const toInt = (s) => s.split('.').reduce((n, part) => n * 256 + Number(part), 0);
  const [base, bitsText] = cidr.split('/');                      // '172.16.0.0', '12'
  const bits = Number(bitsText);
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;  // top 12 bits set
  return ((toInt(ip) & mask) >>> 0) === ((toInt(base) & mask) >>> 0);
}
\`\`\`

Line by line: turn dotted quads into 32-bit numbers, build a mask with the top \`bits\` bits set, and compare the masked network parts. \`172.31.255.255\` is inside \`172.16.0.0/12\` because the first 12 bits match; \`172.32.0.1\` is not. The \`>>> 0\` keeps JavaScript's bit operators unsigned. The drills cover **IPv4 dotted quads plus a few IPv6 literal forms only**; production code should use a real parser and a block list such as Node's \`net.BlockList\`, and rely on network isolation for anything the parser misses. Every fetch in these drills is simulated with injected functions; nothing touches the network.

### Common mistakes

- Checking the hostname string (\`if (host.includes('internal'))\`) instead of the resolved addresses.
- Checking only the first DNS answer, or only the first URL in a redirect chain.
- Resolving for the check and then letting the HTTP client resolve again for the connection.
- Accepting unusual encodings (\`2130706433\`, \`010.0.0.1\`) because a hand-rolled parser read them differently than the HTTP client; reject what you cannot parse unambiguously.
`, [
  quiz({
    slug: 'quiz-registration-check',
    prompt: 'A customer registers a webhook URL and you verify it resolves to a public address. Why is that check not enough on its own?',
    options: [
      'DNS can change before delivery, and the target can redirect to an internal address',
      'Public addresses are never reachable from servers running in a cloud network',
      'Webhook URLs must always be raw IP addresses rather than hostnames',
      'TLS certificates already prevent every redirect to another host',
    ],
    answer: 0,
    hints: ['What can change between registration and delivery?'],
    explanation: 'The check at registration describes the past. The name can be repointed (DNS rebinding) and a redirect can lead anywhere, so checks must run at delivery time, on every hop, against the address you actually connect to.',
    skills: ['crud-validation'],
  }),
  flashcard({
    slug: 'card-metadata-endpoint',
    front: 'Why is the cloud instance metadata endpoint (169.254.169.254) the classic SSRF target?',
    back: 'It is reachable only from inside the instance and can return **credentials** for the instance\'s role. An SSRF bug that reaches it can turn "fetch a URL" into "act as our server". Defenses: block link-local addresses, require session tokens for metadata, and give instances least-privilege roles.',
    explanation: 'Naming this target shows the interviewer you understand why SSRF matters, not just that it exists.',
  }),
  stepsEx({
    slug: 'worked-webhook-ssrf',
    title: 'Users can supply a webhook URL',
    prompt: 'Interviewer: **"Customers can register a webhook URL and we POST events to it. What could go wrong, and how do you design the sender?"**',
    steps: [
      { text: 'Name the risk: the request is made by our servers, from inside our network, to a URL a customer chose. That is server-side request forgery.',
        question: 'What could a malicious URL point at?', options: ['Internal services and the cloud metadata endpoint', 'Only the customer\'s own servers', 'Nothing, because the payload is ours and contains no secrets'], answer: 0 },
      { text: 'Internal admin panels, databases on private addresses, and `169.254.169.254` (instance credentials). Even a POST with our payload can trigger actions on an unauthenticated internal endpoint.',
        question: 'What is the strongest single layer of defense?', options: ['Senders run in an isolated network behind an egress proxy that cannot reach internal ranges', 'A regular expression on the URL', 'Asking customers to promise their URL is safe'], answer: 0 },
      { text: 'Network isolation is the backstop. In the application: https only, standard ports, no credentials in the URL, resolve DNS and reject if any address is private, connect to the checked address, and re-check every redirect with a low cap (or do not follow redirects for webhooks at all).',
        question: 'When should these checks run?', options: ['At every delivery attempt, not only at registration', 'Only once, when the URL is first saved by the customer', 'Only after a failure'], answer: 0 },
      { text: 'Checks run at delivery time because DNS changes. Add limits (short timeouts, small response cap, no response body stored), sign payloads so receivers can verify them (course 42), and alert on deliveries rejected for private addresses: those are either misconfigurations or probes.' },
    ],
    hints: ['Risk, targets, layered defense, timing.'],
    explanation: 'The strong answer names SSRF and a concrete target, puts the network layer first, lists the application checks including rebinding and redirects, and adds detection. It stays defensive throughout: what to block and how to notice probing.',
    skills: ['threat-modeling', 'crud-validation'],
  }),
  fnEx({
    slug: 'cidr-contains',
    title: 'IPv4 CIDR membership',
    prompt: 'Export `cidrContains(cidr, ip)` for IPv4: `cidr` is like `\'172.16.0.0/12\'` and `ip` is a valid dotted quad. Return whether the first `bits` bits of `ip` equal those of the base address. `/0` contains everything. Use unsigned 32-bit arithmetic (`>>> 0`).',
    fn: 'cidrContains',
    cases: casesFrom(cidrRef, [['10.0.0.0/8', '10.200.3.4'], ['172.16.0.0/12', '172.31.255.255'], ['172.16.0.0/12', '172.32.0.1'], ['192.168.1.0/24', '192.168.2.1'],
      ['0.0.0.0/0', '8.8.8.8'], ['169.254.169.254/32', '169.254.169.254'], ['100.64.0.0/10', '100.127.1.1'], ['100.64.0.0/10', '100.128.0.1'], ['224.0.0.0/4', '239.255.255.250']]),
    starter: S('cidrContains(cidr, ip)'),
    solution: CIDR_SRC,
    hints: ['Convert each address to a number: `n * 256 + part` for each part.', 'The mask is `0xffffffff << (32 - bits)`, made unsigned with `>>> 0`; handle `/0` separately.'],
    explanation: 'CIDR math is the foundation of every IP block list. The `/12` and `/10` ranges are the ones people get wrong by eyeballing: 172.31.x.x is private but 172.32.x.x is public, and 100.64.0.0/10 (carrier-grade NAT) ends at 100.127.255.255.',
    skills: ['problem-solving'],
  }),
  fnEx({
    slug: 'is-private-ip',
    title: 'Is this address internal?',
    prompt: 'Export `isPrivateIp(ip)` returning true for addresses an outbound fetcher must refuse. This drill supports a **restricted** set of forms; real code should use a full parser and `net.BlockList`.\n\n' +
      '- **IPv4**: exactly four decimal parts of 1 to 3 digits, each 0-255, with no leading zeros (`010` is rejected). Blocked ranges: `0.0.0.0/8, 10.0.0.0/8, 100.64.0.0/10, 127.0.0.0/8, 169.254.0.0/16, 172.16.0.0/12, 192.168.0.0/16, 224.0.0.0/4, 240.0.0.0/4`.\n' +
      '- **IPv6** (contains `:`, compare case-insensitively): `::1` is private; `::ffff:a.b.c.d` is private if the embedded IPv4 is; any other address starting with `::` is treated as private; otherwise the first group must be 1-4 hex digits, and the address is private if it is in `fc00::/7` (first group `& 0xfe00` is `0xfc00`) or `fe80::/10` (first group `& 0xffc0` is `0xfe80`).\n' +
      '- Anything that does not parse under these rules returns **true** (fail closed).',
    fn: 'isPrivateIp',
    cases: casesFrom(privateRef, IP_CASES.map((ip) => [ip])),
    starter: S('isPrivateIp(ip)'),
    solution: PRIVATE_SRC,
    hints: ['Split the problem: an IPv4 parser that returns a number or null, a CIDR check, and the IPv6 special cases.', 'For IPv6, everything before the first `:` is the first group: `parseInt(head, 16)`.'],
    explanation: 'Failing closed is the key design choice: `2130706433` and `010.0.0.1` are rejected because different parsers read them as different addresses (some as 127.0.0.1 or 8.0.0.1), and an ambiguous address must never be allowed through. IPv4-mapped IPv6 (`::ffff:10.0.0.5`) is a common bypass of IPv4-only lists. Even a careful checker like this is a second layer: the egress network should block internal ranges too.',
    skills: ['crud-validation', 'threat-modeling'],
  }),
  codeEx({
    slug: 'allowed-target',
    title: 'May the fetcher call this URL?',
    prompt:
      'Export `allowedTarget(rawUrl, resolvedIps, policy, isPrivate)`. `policy` is `{ allowHttp, ports, denyHosts? }`; `isPrivate(ip)` is injected (the tests pass the previous exercise\'s `isPrivateIp`). Check in this order and return the first failure as `{ ok: false, reason }`:\n\n' +
      '1. `new URL(rawUrl)` throws: `\'invalid url\'`.\n' +
      '2. Protocol is not `https:` (or `http:` when `allowHttp`): `\'scheme\'`.\n' +
      '3. The URL has a username or password: `\'credentials\'`.\n' +
      '4. The port (explicit, or 443 for https and 80 for http) is not in `ports`: `\'port\'`.\n' +
      '5. The lowercased hostname equals a `denyHosts` entry or ends with `\'.\' + entry`: `\'host\'`.\n' +
      '6. `resolvedIps` is empty: `\'dns\'`.\n' +
      '7. **Any** resolved address is private: `\'private ip\'`.\n\n' +
      'Otherwise return `{ ok: true }`.',
    starter: S('allowedTarget(rawUrl, resolvedIps, policy, isPrivate)'),
    solution: ALLOWED_SRC,
    tests: [
      t('public https target passes', `${has('allowedTarget')}
        ${PRIVATE_SRC.replace('export function', 'function')}
        const policy = { allowHttp: false, ports: [443], denyHosts: ['localhost', 'internal.example.com'] };
        assert.deepStrictEqual(mod.allowedTarget('https://hooks.customer.test/events', ['93.184.216.34'], policy, isPrivateIp), { ok: true });`),
      t('scheme, credentials, port, host', `${has('allowedTarget')}
        ${PRIVATE_SRC.replace('export function', 'function')}
        const policy = { allowHttp: false, ports: [443], denyHosts: ['localhost', 'internal.example.com'] };
        const ip = ['93.184.216.34'];
        assert.deepStrictEqual(mod.allowedTarget('http://hooks.customer.test/', ip, policy, isPrivateIp), { ok: false, reason: 'scheme' });
        assert.deepStrictEqual(mod.allowedTarget('ftp://hooks.customer.test/', ip, policy, isPrivateIp), { ok: false, reason: 'scheme' });
        assert.deepStrictEqual(mod.allowedTarget('https://user:pw@hooks.customer.test/', ip, policy, isPrivateIp), { ok: false, reason: 'credentials' });
        assert.deepStrictEqual(mod.allowedTarget('https://hooks.customer.test:8443/', ip, policy, isPrivateIp), { ok: false, reason: 'port' });
        assert.deepStrictEqual(mod.allowedTarget('https://API.Internal.Example.com/', ip, policy, isPrivateIp), { ok: false, reason: 'host' });
        assert.deepStrictEqual(mod.allowedTarget('not a url', ip, policy, isPrivateIp), { ok: false, reason: 'invalid url' });`),
      t('every resolved address must be public', `${has('allowedTarget')}
        ${PRIVATE_SRC.replace('export function', 'function')}
        const policy = { allowHttp: true, ports: [80, 443] };
        assert.deepStrictEqual(mod.allowedTarget('https://mixed.test/', ['93.184.216.34', '10.0.0.5'], policy, isPrivateIp), { ok: false, reason: 'private ip' });
        assert.deepStrictEqual(mod.allowedTarget('https://gone.test/', [], policy, isPrivateIp), { ok: false, reason: 'dns' });
        assert.deepStrictEqual(mod.allowedTarget('http://[::1]/', ['::1'], policy, isPrivateIp), { ok: false, reason: 'private ip' });
        assert.deepStrictEqual(mod.allowedTarget('http://example.test/', ['93.184.216.34'], policy, isPrivateIp), { ok: true });`),
    ],
    hints: ['`new URL` gives you `protocol`, `username`, `password`, `port` (empty for defaults), and `hostname`.', 'Use `some` over the resolved addresses: one private answer is enough to refuse.'],
    explanation: 'The order of checks mirrors cost and certainty: cheap syntactic rules first, then DNS. Checking **every** resolved address matters because a name can return both a public and an internal record, and the HTTP client may pick either. This check is necessary but not sufficient: the caller must also connect to the checked address and repeat the check on redirects.',
    skills: ['crud-validation', 'threat-modeling'],
    reviewOf: ref(M, 'ssrf', 'follow-redirects'),
  }),
  outputEx({
    slug: 'output-cidr-trace',
    title: 'Inside the range or not?',
    code: code`
      const toInt = (s) => s.split('.').reduce((n, p) => n * 256 + Number(p), 0);
      function inRange(cidr, ip) {
        const [base, bits] = cidr.split('/');
        const mask = (0xffffffff << (32 - Number(bits))) >>> 0;
        return ((toInt(ip) & mask) >>> 0) === ((toInt(base) & mask) >>> 0);
      }
      const checks = [
        ['172.16.0.0/12', '172.20.1.1'],
        ['172.16.0.0/12', '172.32.0.1'],
        ['169.254.0.0/16', '169.254.169.254'],
        ['10.0.0.0/8', '11.0.0.1'],
      ];
      for (const [cidr, ip] of checks) console.log(ip + ' in ' + cidr + ': ' + inRange(cidr, ip));
      console.log('mask /12 = ' + ((0xffffffff << 20) >>> 0).toString(16));`,
    hints: ['A /12 keeps the first 12 bits: 172 and the top four bits of the second octet.'],
    explanation: '172.20.x.x shares the first 12 bits with 172.16.0.0, but 172.32.x.x does not (32 is 0010 0000 versus 16, 0001 0000, in the second octet). The metadata address sits inside 169.254.0.0/16, and 11.0.0.1 is outside 10.0.0.0/8. The /12 mask is fff00000 in hex.',
  }),
  parsonsEx({
    slug: 'parsons-cidr-mask',
    title: 'CIDR membership',
    prompt: 'Arrange the lines into `inCidr(ip, cidr)`. `toInt` converts a dotted quad to a number.',
    lines: [
      'function inCidr(ip, cidr) {',
      "  const [base, bitsText] = cidr.split('/');",
      '  const bits = Number(bitsText);',
      '  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;',
      '  return ((toInt(ip) & mask) >>> 0) === ((toInt(base) & mask) >>> 0);',
      '}',
    ],
    distractors: ['  const mask = (0xffffffff >>> (32 - bits)) >>> 0;'],
    hints: ['The mask keeps the **leftmost** bits.'],
    explanation: 'Parse the CIDR, compute the prefix length, build the mask, compare the masked addresses. The distractor shifts the wrong way and keeps the rightmost bits, so it compares host parts instead of network parts.',
    skills: ['problem-solving'],
  }),
  spotEx({
    slug: 'spot-every-vs-some',
    title: 'The fetcher reaches an internal host',
    prompt: '`mixed.test` resolves to `[\'93.184.216.34\', \'10.0.0.5\']`. `allowedTarget` lets it through, and the fetcher sometimes connects to the internal address. Click the buggy line.',
    code: code`
      function allowedTarget(rawUrl, ips, isPrivate) {
        const url = new URL(rawUrl);
        if (url.protocol !== 'https:') return false;
        if (!ips.length) return false;
        if (ips.every((ip) => isPrivate(ip))) return false;
        return true;
      }`,
    bugLines: [5],
    hints: ['Should one private answer be enough to refuse?'],
    explanation: 'Line 5 refuses only when **all** answers are private, so a name with one public and one internal record passes. It must use `some`: any private answer means the client might connect there. (Connecting to the specific checked address closes the rest of the gap.)',
    skills: ['debugging', 'crud-validation'],
  }),
  matchEx({
    slug: 'match-ssrf-controls',
    title: 'SSRF vector to control',
    prompt: 'Match each SSRF scenario with the control that addresses it.',
    pairs: [
      ['Webhook URL saved months ago', 'Re-check at every delivery'],
      ['Target answers with a redirect', 'Re-check each hop and cap redirects'],
      ['DNS answer changes after the check', 'Connect to the address you checked'],
      ['Metadata endpoint on a link-local address', 'Block link-local and require metadata tokens'],
      ['Untrusted images and PDFs to process', 'Isolated worker with no internal network'],
      ['A parser bug lets a bad address through', 'Egress proxy that blocks internal ranges'],
    ],
    hints: ['Each control closes a specific gap.'],
    explanation: 'No single check stops SSRF; each control closes a gap the others leave. The egress proxy is the one that still works when the application logic is wrong, which is why it belongs at the top of the answer.',
  }),
  writtenEx({
    slug: 'written-import-from-url',
    title: 'Mock answer: "import image from URL"',
    difficulty: 2,
    reviewOf: ref(M, 'ssrf', 'written-pdf-incident'),
    prompt: 'Interviewer: **"We are adding \'set your profile picture from a URL\'. Design the fetch path."** Write your spoken answer (6 to 10 sentences). Cover where the fetch runs, the checks, the limits, and what happens to the image afterward.',
    starter: 'Where the fetch runs:\n\nChecks before and during the fetch:\n\nLimits:\n\nProcessing the image:\n\nWhat the user sees:\n',
    solution:
      'The request handler only validates the URL syntactically and enqueues a job; the actual fetch runs in a separate worker pool in an isolated network segment whose only route out is an egress proxy that blocks private and link-local ranges. In the worker, I parse the URL, allow only https on port 443, reject embedded credentials, resolve the host, and refuse if any resolved address is private, then connect to the exact address I checked so DNS cannot change in between. I follow at most two redirects and re-run every check on each one. Limits: a 5-second total timeout, a 5 MB response cap enforced while streaming, and only image content types. The bytes are then decoded and re-encoded by an image library running in a sandboxed process with no network at all and memory and CPU limits, because image parsers are a common source of vulnerabilities, and re-encoding strips metadata and any embedded content. The result is stored in object storage under a new key; we never serve the original bytes. The user sees "processing" and then the new avatar, or a generic error; we do not echo back internal error details, so the feature cannot be used to probe our network. Rejected fetches are logged with the reason, and spikes of private-address rejections alert security.',
    rubric: [
      { id: 'mid-async-worker', label: 'Mid bar: fetches asynchronously in a worker rather than inside the request handler.' },
      { id: 'mid-checks', label: 'Mid bar: applies scheme, port, and private-address checks on resolved IPs.' },
      { id: 'mid-redirects', label: 'Mid bar: re-checks redirects and caps them.' },
      { id: 'mid-limits', label: 'Mid bar: sets timeout, size, and content-type limits.' },
      { id: 'senior-network-isolation', label: 'Senior bar: puts the fetcher behind network isolation or an egress proxy as the backstop.' },
      { id: 'senior-sandboxed-processing', label: 'Senior bar: sandboxes image decoding and re-encodes instead of storing the original bytes, and avoids error messages that leak internal reachability.' },
    ],
    hints: ['Where, checks, limits, processing, response.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior additions treat the fetch and the file as two separate untrusted inputs and assume the application checks might fail.',
    skills: ['threat-modeling', 'background-jobs'],
  }),
  writtenEx({
    slug: 'written-pdf-incident',
    title: 'Senior follow-up: the PDF renderer reached the metadata endpoint',
    difficulty: 3,
    prompt: 'Interviewer: **"A security researcher reports that your \'export to PDF\' feature, which renders user-provided HTML, fetched the cloud metadata endpoint through an image tag. The response appeared inside the generated PDF. Walk me through your response and the architectural fix."** Write your spoken answer (8 to 12 sentences). Stay on defense: containment, investigation, fix, and prevention.',
    starter: 'Immediate containment:\n\nInvestigation:\n\nArchitectural fix:\n\nPrevention elsewhere:\n\nCommunication:\n',
    solution:
      'First, containment within the hour: disable remote resource loading in the renderer or turn off the export feature behind its flag, and rotate the credentials of the role attached to the renderer instances, assuming whatever the metadata endpoint returned has been exposed. Then investigate: which role and permissions those credentials had, whether the cloud audit logs show them used from anywhere other than our instances, and how long the feature has allowed remote fetches, using renderer logs to find other exports that touched internal addresses. The root cause is architectural, not one missing check: an HTML renderer is a browser, and it ran in our main network with an instance role. The fix is to run rendering in an isolated sandbox with no network access at all; images the user wants must be fetched beforehand by our hardened fetcher, which enforces the private-address, redirect, and size rules, and passed to the renderer as data. The renderer instances get no cloud role, and the metadata service is configured to require session tokens and to be unreachable from containers. I would then look for the same pattern elsewhere: anything that renders or parses user content, such as link previews, SVG handling, and document conversion, gets the same treatment. Prevention: an egress proxy for all outbound traffic from workers, an alert on any request to link-local addresses, and adding SSRF cases to our security test suite. Finally, thank the researcher, confirm the fix with them, and write a postmortem that records the decision to treat all content renderers as untrusted code.',
    rubric: [
      { id: 'mid-contain', label: 'Mid bar: contains quickly (disable remote loading or the feature) and rotates the exposed credentials.' },
      { id: 'mid-investigate', label: 'Mid bar: investigates the exposed role\'s permissions and whether the credentials were used elsewhere.' },
      { id: 'mid-isolate-renderer', label: 'Mid bar: isolates the renderer from the network and internal addresses.' },
      { id: 'senior-root-cause', label: 'Senior bar: names the architectural root cause (a renderer is a browser running with an instance role) rather than one missing check.' },
      { id: 'senior-prefetch-pattern', label: 'Senior bar: moves fetching to a hardened fetcher and passes data to a no-network renderer, removing the instance role.' },
      { id: 'senior-generalize', label: 'Senior bar: generalizes to other content processors and adds detection (egress proxy, link-local alerts) plus a postmortem.' },
    ],
    hints: ['Assume the credentials are exposed.', 'Why could a renderer reach the metadata endpoint at all?'],
    explanation: 'This follow-up tests incident judgment and architectural thinking together. Checking every Mid bar item is a solid mid-level answer; the Senior bar items move from patching one check to removing the capability (no network, no role) and finding the same pattern elsewhere.',
    skills: ['threat-modeling', 'senior-signals'],
  }),
  codeEx({
    slug: 'follow-redirects',
    title: 'Challenge: a redirect-safe fetcher',
    difficulty: 3,
    prompt:
      'Export `followRedirects(startUrl, { resolve, fetchHop, check, maxRedirects })`. Everything is injected and synchronous: `resolve(host)` returns an array of IPs (it may answer differently each call), `check(url, ips)` returns `{ ok: true }` or `{ ok: false, reason }`, and `fetchHop(url, ip)` performs one request **to that exact IP** and returns `{ status, location?, body? }`.\n\n' +
      'Starting with `hops = 0`, for each hop:\n\n' +
      '1. Parse the hostname with `new URL(current)` (a parse error returns `{ ok: false, reason: \'invalid url\', url: current, hops }`).\n' +
      '2. **Re-resolve** the host with `resolve` (every hop, even the same host) and run `check(current, ips)`. On failure return `{ ok: false, reason, url: current, hops }`.\n' +
      '3. Call `fetchHop(current, ips[0])`: connect to an address you checked.\n' +
      '4. A status of 301, 302, 303, 307, or 308 with a `location` is a redirect. If `hops` already equals `maxRedirects`, return `{ ok: false, reason: \'too many redirects\', url: current, hops }`. Otherwise resolve `location` against `current` (`new URL(location, current).href`), add one to `hops`, and repeat.\n' +
      '5. Any other response returns `{ ok: true, status, body, url: current, hops }` (`body` defaults to `null`).',
    starter: S('followRedirects(startUrl, { resolve, fetchHop, check, maxRedirects })'),
    solution: FOLLOW_SRC,
    tests: [
      t('a redirect to the metadata endpoint is refused before it is fetched', `${has('followRedirects')}
        ${CHECK_PRELUDE}
        const dns = { 'img.example.net': ['93.184.216.34'], '169.254.169.254': ['169.254.169.254'] };
        const fetched = [];
        const fetchHop = (url, ip) => { fetched.push(url); return { status: 302, location: 'http://169.254.169.254/latest/meta-data/' }; };
        const r = mod.followRedirects('https://img.example.net/a.png', { resolve: (h) => dns[h] ?? [], fetchHop, check, maxRedirects: 3 });
        assert.deepStrictEqual(r, { ok: false, reason: 'private ip', url: 'http://169.254.169.254/latest/meta-data/', hops: 1 });
        assert.deepStrictEqual(fetched, ['https://img.example.net/a.png'], 'the internal URL is never fetched');`),
      t('DNS rebinding: re-resolve every hop and pin the checked address', `${has('followRedirects')}
        ${CHECK_PRELUDE}
        let calls = 0;
        const resolve = (h) => { calls++; return calls === 1 ? ['93.184.216.34'] : ['127.0.0.1']; };
        const seen = [];
        const fetchHop = (url, ip) => { seen.push(ip); return { status: 301, location: '/two' }; };
        const r = mod.followRedirects('https://rebind.attacker.test/one', { resolve, fetchHop, check, maxRedirects: 5 });
        assert.deepStrictEqual(r, { ok: false, reason: 'private ip', url: 'https://rebind.attacker.test/two', hops: 1 });
        assert.equal(calls, 2, 'the host is resolved again on the second hop');
        assert.deepStrictEqual(seen, ['93.184.216.34'], 'fetchHop receives the address that was checked');`),
      t('relative redirects and success', `${has('followRedirects')}
        ${CHECK_PRELUDE}
        const fetchHop = (url) => (url.endsWith('/start') ? { status: 307, location: '/next?x=1' } : { status: 200, body: 'ok' });
        const r = mod.followRedirects('https://a.example.com/start', { resolve: () => ['93.184.216.34'], fetchHop, check, maxRedirects: 2 });
        assert.deepStrictEqual(r, { ok: true, status: 200, body: 'ok', url: 'https://a.example.com/next?x=1', hops: 1 });
        const r2 = mod.followRedirects('https://a.example.com/plain', { resolve: () => ['93.184.216.34'], fetchHop: () => ({ status: 404 }), check, maxRedirects: 2 });
        assert.deepStrictEqual(r2, { ok: true, status: 404, body: null, url: 'https://a.example.com/plain', hops: 0 });`),
      t('redirect loops are capped', `${has('followRedirects')}
        ${CHECK_PRELUDE}
        let n = 0;
        const fetchHop = () => { n++; return { status: 302, location: 'https://loop.example.com/again' }; };
        const r = mod.followRedirects('https://loop.example.com/again', { resolve: () => ['93.184.216.34'], fetchHop, check, maxRedirects: 3 });
        assert.deepStrictEqual(r, { ok: false, reason: 'too many redirects', url: 'https://loop.example.com/again', hops: 3 });
        assert.equal(n, 4);`),
    ],
    hints: ['A `for (let hops = 0; ; hops++)` loop with `continue` for redirects keeps the counter straight.', 'Pass `ips[0]` from the same resolution you checked; never let the fetch resolve on its own.', '`new URL(\'/two\', \'https://host/one\').href` resolves a relative location.'],
    explanation: 'Each rule closes a known bypass: re-resolving defeats a DNS answer that changes between hops, pinning the checked address defeats a change between check and connect, re-checking each hop defeats redirects into internal ranges, and the cap defeats loops. The tests prove the internal URL is never fetched, which is the property a reviewer cares about. In production, the egress network enforces the same rules a second time.',
    skills: ['threat-modeling', 'crud-validation'],
  }),
]);

export default module_(M, 'Abuse and Server-Side Risks in Product Features', [accountAbuse, ssrf]);
