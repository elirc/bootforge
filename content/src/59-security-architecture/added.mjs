import { quiz, estimateEx, reviewEx, branchEx, retrieve } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';

// Wave 15 (c17b): new practice for Security Architecture. Diagrams, a diff review and a debugging session become
// the design item of their lessons' core sets; two quizzes open the authorization module with retrievals of the
// auth-flows ideas it builds on.

export const DIAG = {
  fileSharing: diagramEx({
    slug: 'critique-file-sharing', task: 'critique', title: 'Critique: a file-sharing service', tier: 'core',
    prompt: 'A B2B file-sharing service stores files for many tenants. Flag each box or arrow that lets data cross a trust boundary without the controls it needs, and tag the problem. Leave the parts that are fine alone: a flag on a healthy part counts against you.',
    given: { elements: [['web', 'client', 'Browser'], ['gw', 'service', 'API gateway', 2], ['api', 'service', 'Files API', 2], ['admin', 'service', 'Admin panel', 2], ['scan', 'third-party', 'Virus-scan vendor'],
      ['blobs', 'db', 'File storage', 2], ['db', 'db', 'Files DB (all tenants)', 2], ['report', 'worker', 'Usage email job', 2]],
      flows: [['web', 'gw', 'sync', 'HTTPS + session cookie'], ['gw', 'api', 'sync', 'authenticated, tenant from session'], ['web', 'admin', 'sync', 'admin.example.com, no login (internal tool)'],
        ['admin', 'db', 'sync', 'read and edit any row'], ['api', 'scan', 'sync', 'scan every upload before responding'], ['api', 'blobs', 'sync', 'store file'], ['api', 'db', 'sync', 'scoped by tenant_id'],
        ['report', 'db', 'sync', "each tenant's email built from SELECT * FROM files"]] },
    flaws: [
      { target: 'f3', tag: 'no-auth', why: 'The admin panel is reachable from the internet with no login, and it can read and edit every tenant\'s rows. Put it behind SSO and the VPN, with its own authorization and an audit log of every read.' },
      { target: 'f5', tag: 'sync-third-party', why: 'Every upload waits for an outside vendor before responding, so a slow or failing scanner fails uploads for everyone. Store the file as quarantined, scan asynchronously, and serve it only once the scan passes.' },
      { target: 'f8', tag: 'cross-tenant', why: 'The email job builds each tenant\'s report from an unscoped query over every tenant\'s files: one bug in the grouping mails a customer another customer\'s file names. Run the job per tenant through the scoped repository.' },
    ],
    hints: ['Which arrow crosses from the internet into the system without authentication?', 'Which query is not scoped by tenant?'],
    explanation: 'Threat modeling starts from the diagram: mark where trust changes (internet to admin tool, request path to a vendor, one tenant to another) and check the controls on each crossing. The gateway and the scoped API are fine; the risks sit on the side paths.',
    skills: ['threat-modeling', 'multi-tenancy'],
  }),
  pciScope: diagramEx({
    slug: 'diagram-pci-scope', title: 'Draw checkout that keeps card data out of scope', tier: 'core',
    prompt: 'Checkout must take card payments while keeping your own systems out of PCI scope. **Draw it:** the shopper types the card into the payment provider\'s hosted fields (not into your page\'s form); the browser sends checkout only the token the fields return; your checkout API charges that token through the provider\'s payments API and saves the order with the token and the last four digits. You store no card numbers. Not every part belongs.',
    parts: [['web', 'client', 'Shopper browser'], ['fields', 'third-party', 'Provider hosted fields'], ['api', 'service', 'Checkout API', 2], ['psp', 'third-party', 'Provider payments API'],
      ['orders', 'db', 'Orders DB'], ['vault', 'db', 'Card numbers table']],
    constraints: [
      { rule: 'edge', from: 'web', to: 'fields', label: 'The card number goes from the browser straight to the hosted fields' },
      { rule: 'edge', from: 'web', to: 'api', label: 'The browser sends checkout the token' },
      { rule: 'noEdge', from: 'fields', to: 'api', label: 'The hosted fields never post card data to your API' },
      { rule: 'edge', from: 'api', to: 'psp', mode: 'sync', label: 'Checkout charges the token through the provider\'s API' },
      { rule: 'edge', from: 'api', to: 'orders', label: 'Checkout saves the order with the token and last four digits' },
      { rule: 'absent', node: 'vault', label: 'Your systems store no card numbers' },
    ],
    reference: { elements: ['web', 'fields', 'api', 'psp', 'orders'], flows: [
      ['web', 'fields', 'sync', 'card number (iframe)'], ['web', 'api', 'sync', 'POST /checkout with token'], ['api', 'psp', 'sync', 'charge token'], ['api', 'orders', 'sync', 'order + token + last4']] },
    hints: ['Which box is the only one that ever sees the card number?', 'What does your API receive instead?'],
    explanation: 'Scope follows the card number: any system that stores, processes or transmits it, or connects to one that does, is in scope. Hosted fields keep the number in the provider\'s iframe, so checkout, the orders database and everything connected to them handle only tokens and stay out of the cardholder data environment.',
    skills: ['compliance', 'security'],
  }),
};

export const REVIEW_PII = reviewEx({
  slug: 'review-encrypt-pii', title: 'Review: encrypting phone numbers', tier: 'core',
  prompt: 'This PR encrypts phone numbers at rest, as a security review asked. Support must still find a user by phone number. Flag each line that breaks the encryption or leaks the number, and tag it.',
  code: [
    "import { createCipheriv } from 'node:crypto';",
    "const KEY = Buffer.from('9f2c1e0d4b7a8c6f5e3d2b1a0f9e8d7c6b5a49382716f5e4d3c2b1a09f8e7d6c', 'hex');",
    'const IV = Buffer.alloc(12, 0);',
    '',
    'export function encryptPhone(phone) {',
    "  const cipher = createCipheriv('aes-256-gcm', KEY, IV);",
    "  const data = Buffer.concat([cipher.update(phone, 'utf8'), cipher.final()]);",
    "  return data.toString('base64');",
    '}',
    '',
    'export function savePhone(db, userId, phone) {',
    "  console.log('saving phone', userId, phone);",
    "  db.run('UPDATE users SET phone = ?, phone_search = ? WHERE id = ?', encryptPhone(phone), phone, userId);",
    '}',
  ].join('\n'),
  issues: [
    { match: 'const KEY = Buffer.from(', category: 'security', note: 'The key is in the source, so it is in git history, every build and every laptop. Use envelope encryption: a data key from the KMS, stored wrapped next to the data, with the master key never leaving the KMS.' },
    { match: 'const IV = Buffer.alloc(12, 0);', category: 'security', note: 'A fixed IV with one key breaks AES-GCM: equal numbers encrypt identically, and reusing a nonce lets an attacker forge and recover data. Use a fresh random 12-byte IV per encryption and store it with the ciphertext.' },
    { match: "return data.toString('base64');", category: 'bug', note: 'Neither the IV nor the authentication tag (`cipher.getAuthTag()`) is stored, so the value can never be decrypted or checked for tampering. Store iv, tag, ciphertext and the key id together.' },
    { match: "console.log('saving phone'", category: 'security', note: 'The plaintext number goes to the logs next to the user id. Log the user id only, or run log payloads through redaction.' },
    { match: 'phone_search = ?', category: 'security', note: 'The search column stores the plaintext, which undoes the encryption. Store a blind index: an HMAC of the normalized number with a separate key, and search by that.' },
  ],
  hints: ['Where does the key live, and what changes per encryption?', 'How would support search without the plaintext?'],
  explanation: 'Encryption at rest is only as good as key handling: a KMS-wrapped data key, a unique nonce, a stored tag. The second half of the requirement, search, is met with a blind index, not by keeping a plaintext copy.',
  skills: ['encryption', 'security'],
});

export const DEBUG_STUFFING = branchEx({
  slug: 'debug-stuffing-wave', title: 'Debugging session: a credential-stuffing night', tier: 'core',
  prompt: 'At **02:00** failed logins jumped from 200 to **90,000 an hour**; about 0.4% of attempts succeed. Support has two reports of accounts whose payout email changed overnight.',
  steps: [
    { text: 'The failures come from about 12,000 IP addresses, each trying 5-10 different accounts once. Most of the accounts tried are real customers.', options: [
      { text: 'Block every IP that failed more than 3 logins', result: 'Most IPs fail fewer than 10 times across many accounts, so the attack barely slows, and a hotel network full of real users is blocked.' },
      { text: 'Treat it as credential stuffing: add friction by risk (many accounts per IP, new device, bad reputation) and reset accounts that logged in from attack IPs', correct: true, result: 'Friction stops 97% of attempts at the CAPTCHA step; 360 accounts that logged in from attack IPs are reset and their sessions revoked.' },
      { text: 'Lock every account that had a failed login tonight', result: '60,000 real customers are locked out in the morning: the attacker has caused the outage for you.' }] },
    { text: 'The attempts drop, then return through residential proxies that pass the CAPTCHA. Successful logins from new devices rise again.', question: 'What next?', options: [
      { text: 'Make the CAPTCHA harder', result: 'Solving farms pass it within an hour, while real users fail it more often.' },
      { text: 'Require MFA or an emailed code for logins from new devices, and check passwords against a breached-password list', correct: true, result: 'Takeovers stop; a real user with a new phone sees one extra step.' },
      { text: 'Shorten every session to 5 minutes', result: 'The bots log in again automatically, and customers are logged out all day.' }] },
    { text: 'Takeovers have stopped. The two payout-email changes went through before the new friction was in place.', options: [
      { text: 'Close the incident: logins are protected now', result: 'The weekly payout sends money to the attackers\' addresses.' },
      { text: 'Disable payouts for every seller this week', result: 'Every seller is hurt to fix a handful of accounts.' },
      { text: 'Require re-authentication and a confirmation to the old address for payout changes, and review every payout change since 02:00', correct: true, result: 'Three more changed payout addresses are found and reverted before the weekly payout.' }] },
  ],
  resolution: 'Risk-based friction, MFA for new devices, breached-password checks and protected payout changes, rolled out layer by layer while measuring how many real users were challenged. No single wall would have worked: each layer the attacker passed was caught by the next.',
  explanation: 'Credential stuffing uses valid passwords from other breaches, spread thin across IPs, so per-IP blocks and account lockouts hurt users more than attackers. Layered, progressive friction plus protection of the sensitive actions is the design answer.',
  skills: ['abuse-prevention', 'debugging'],
});

export const EST_SMS = estimateEx({
  slug: 'est-sms-pumping', title: 'Estimate: what SMS pumping costs over a weekend', unit: 'dollars', answer: 432000, tolerance: { rel: 0.15 },
  prompt: 'Your signup flow sends a verification SMS to any number entered. A fraud ring scripts it at **50 requests a second** to premium-rate numbers for a whole weekend (**48 hours**). Each SMS costs you about **$0.05**, and nothing caps the volume.\n\n**How much does the weekend cost?**',
  chain: '- 50/s × 3,600 s × 48 h = 8,640,000 messages\n- × $0.05 ≈ **$432,000**',
  decides: 'Expensive features need caps before launch: per-account, per-IP and per-country quotas, a daily spend limit with an alert, and blocking premium-rate prefixes. Abuse can be financial, not only a security breach.',
  hints: ['Messages per second × seconds in the weekend.'],
  skills: ['abuse-prevention'],
});

export const QUIZ = {
  idor: retrieve('auth-flows/authorization/scope-queries-by-owner', quiz({
    slug: 'quiz-idor-scope', title: 'An invoice by id',
    prompt: '`GET /invoices/:id` checks that the user is logged in, then loads the invoice by id. What is missing?',
    options: ["Scoping the query to the caller's account", 'A shorter session timeout', 'Rate limiting on the endpoint', 'Returning 403 instead of 404, so callers know the invoice exists'],
    answer: 0,
    hints: ['Can user A load user B\'s invoice by changing the id?'],
    explanation: 'Authentication says who the caller is; the query must still be scoped to what they own (`WHERE id = ? AND account_id = ?`), or any id is readable. A not-yours invoice gets the same 404 as a missing one.',
    skills: ['authorization'],
  })),
  permissions: retrieve('auth-flows/authorization/check-permissions-not-roles', quiz({
    slug: 'quiz-permission-function', title: 'Roles scattered through handlers',
    prompt: "Forty handlers check `user.role === 'admin' || user.role === 'owner'`. A new billing-manager role must edit invoices. What is the better structure?",
    options: ['One policy function, can(user, action, invoice), used everywhere', 'Add the new role name to all forty checks', 'Give billing managers the admin role', 'Check the roles in the frontend only, to keep the API simple'],
    answer: 0,
    hints: ['Where would the next role change be made?'],
    explanation: 'One policy function turns roles into permissions in one place, so a new role is one change and one test. This lesson builds on it: the policy can be role-based, attribute-based or relationship-based behind the same call.',
    skills: ['authorization'],
  })),
  spendCap: quiz({
    slug: 'quiz-spend-cap', title: 'Caps for expensive features',
    prompt: 'A new "export to PDF" feature costs about $0.02 of compute per page. Which control belongs in the launch plan?',
    options: ['Per-account quotas and a daily spend cap with an alert', 'A CAPTCHA on the login page and on the signup form', 'Longer password requirements for every account allowed to export', 'Encrypting the exported PDFs at rest with a per-tenant key'],
    answer: 0,
    hints: ['What stops one account from running up the bill?'],
    explanation: 'Expensive operations (exports, SMS, AI calls) are abuse targets because each request costs money. Quotas per account and plan, a spend cap and an anomaly alert bound the damage before it shows up on the bill.',
    skills: ['abuse-prevention'],
  }),
};
