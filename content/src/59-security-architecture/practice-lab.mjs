import { lesson, module_, flashcard, stepsEx } from '../_lib.mjs';

// Practice Lab: the whole Security Architecture course as a recall deck and worked examples. The parsons, fill-in,
// spot-the-bug and matching lab lessons were cut in wave 15 (C R3, c17b): each lesson keeps its own items.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course, in course order: threat modeling, authorization, keys and secrets, abuse and SSRF, then operator access and compliance. **Say the answer out loud before you flip.** In the interview you will be asked "How would you secure this?" with no notes, so out-loud retrieval is the closest practice to the real thing.

After you flip, rate yourself honestly:

- **Again**: you could not produce it, or it was wrong. It comes back soon.
- **Got it**: you produced it with some effort.
- **Easy**: instant and complete, the way you would want to say it to an interviewer.

### Worked example

Card: *Until when must an old token signing key stay verifiable?*

1. Commit first: "Until it stops signing plus one token lifetime, because the last token it signed lives that long."
2. Flip and compare. The back says \`signUntil + tokenTtl\` and adds that the new key must be published before it signs.
3. You had the main rule but not the publishing half, so **Got it** is fair, not **Easy**. Note the missing half; it is exactly the follow-up an interviewer asks.

### Common mistakes

- Flipping before committing to an answer. Recognition feels like knowing, but it is not recall.
- Answering with a buzzword ("use a KMS") instead of the mechanism and its trade-off.
- Rating **Easy** when you needed the card to remember the second half of the answer.
- Skipping the cards from the module you found easiest; the interview will not skip it.
`, [
  flashcard({ slug: 'card-lab-boundary', front: 'What makes an arrow on a data-flow diagram worth discussing in a threat model?', back: 'It **crosses a trust boundary** (internet to edge, app to data tier, your system to a third party). Each crossing arrow needs authentication, authorization, validation, and encryption in transit, and arrows into stores need authorization even from inside.', explanation: 'Crossing arrows are the agenda; internal arrows mostly need least privilege.' }),
  flashcard({ slug: 'card-lab-stride-flow', front: 'Which STRIDE categories apply to a data flow, and which to a log store?', back: 'A data flow: **Tampering, Information disclosure, Denial of service**. A log store adds **Repudiation**, because whoever can edit the log can deny what they did.', explanation: 'STRIDE-per-element keeps a five-minute threat model short.' }),
  flashcard({ slug: 'card-lab-deny-overrides', front: 'What does "deny overrides, default deny" mean for a policy engine?', back: 'If any matching rule denies, the answer is deny; otherwise any matching allow wins; if nothing matches, deny. Conditions on **missing** attributes are false, so absent data never grants access.', explanation: 'This combination makes overlays like legal holds safe and unmatched requests fail closed.' }),
  flashcard({ slug: 'card-lab-rebac-visited', front: 'Why does a relationship-based permission check need a visited set?', back: 'Groups can contain each other and folders can form cycles, so the graph search would loop forever. A visited set of `object#relation` pairs makes each pair expand once, and the check terminates.', explanation: 'A hanging permission check takes down every page that calls it.' }),
  flashcard({ slug: 'card-lab-revocation', front: 'How do you estimate how long a revoked user keeps access?', back: 'Add the stale windows of every layer between the source of truth and the check (session cache, decision cache, policy cache, replica lag). Push invalidation shrinks a layer to its push lag; **token claims cannot be pushed**, only shortened or removed.', explanation: 'A number is a better answer than "eventually consistent".' }),
  flashcard({ slug: 'card-lab-dual-user', front: 'What are the steps of a dual-user database credential rotation?', back: 'Set a new password on the user the app is **not** using, verify it, switch the app to it, wait for old connections to drain, and only then rotate the other user.', explanation: 'At every moment the app holds a credential known to work.' }),
  flashcard({ slug: 'card-lab-dek-kek', front: 'In envelope encryption, what are the DEK and the KEK, and why does the split matter?', back: 'The **DEK** (data key) encrypts the field locally; the **KEK** (master key) lives in the KMS and only wraps DEKs. Bulk data never reaches the KMS, unwrapped DEKs can be cached briefly, and rotating the KEK only rewraps DEKs.', explanation: 'Per-tenant DEKs also enable crypto-shredding (course 58).' }),
  flashcard({ slug: 'card-lab-tokenization', front: 'How does tokenization differ from field encryption?', back: 'Tokenization replaces the value with a random token, and only a guarded vault maps tokens back; most systems never hold the value or any key. Field encryption keeps ciphertext in place, so any system with the key can decrypt.', explanation: 'Tokenization shrinks how many systems are in scope; encryption protects data where it lives.' }),
  flashcard({ slug: 'card-lab-ssrf-layers', front: 'Name the layers of an SSRF defense, strongest first.', back: '**Network isolation** with an egress proxy; then application checks at fetch time (scheme and port allowlist, resolve DNS and reject if any address is private, connect to the checked address, re-check every redirect, size and time caps); then platform hardening (token-required metadata service, least-privilege roles, isolated file processing).', explanation: 'The network layer still holds when the application check has a bug.' }),
  flashcard({ slug: 'card-lab-pci', front: 'What puts a system in PCI scope, and what is the biggest lever to shrink it?', back: 'Storing, processing, or transmitting card data (the CDE), or being **connected** to a system that does. The biggest lever: collect cards with the provider\'s hosted fields so your systems only see tokens, then segment what remains.', explanation: 'A simplified model; the assessor confirms real scope.' }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through a solution one step at a time. At each checkpoint, **predict the next step before you reveal it**, as if you were the candidate. A wrong prediction shows exactly which habit needs work: finding the risky arrow, adding up a window, scheduling a rotation, or checking a hop.

### Worked example

Prompt: "A redirect chain goes from a public image host to \`http://169.254.169.254/\`."

1. Predict: is the first hop fine? Yes: public address, allowed scheme.
2. Predict: what happens at the redirect? Re-resolve the new host and run every check again; the metadata address is link-local, so the fetch stops **before** connecting.
3. The prediction step is where you rehearse the rule "every hop is a new request" until it is automatic.

### Common mistakes

- Clicking through without predicting, which turns practice into reading.
- Checking only whether your answer matched, not whether your reasoning did.
- Skimming the final step. It usually holds the wrap-up an interviewer listens for: the number, the trade-off, or the next risk.
`, [
  stepsEx({
    slug: 'worked-lab-export-review',
    title: 'Reviewing a bulk export feature',
    prompt: 'A teammate proposes `GET /workspaces/:id/export`, which zips every document in a workspace. The gateway checks the token; the export worker reads the documents database with a shared admin role. Review it like an interviewer would.',
    steps: [
      { text: 'Threat model first: the endpoint is an internet-facing entry point that reaches the most sensitive store, every document in a workspace.',
        question: 'What is the most likely serious bug?', options: ['A user exports a workspace they do not belong to, because only the token is checked', 'The zip file is too small', 'The export button is the wrong color'], answer: 0 },
      { text: 'The gateway knows the caller but not workspace membership. The service must check that the caller may export *this* workspace, through the shared permission check, and the worker should use a role limited to reading that tenant\'s documents.',
        question: 'An admin removes the user mid-export. What should happen?', options: ['The export re-checks permission at a recent version before delivering, so a removed user does not receive it', 'Nothing; the export already started', 'The workspace is deleted'], answer: 0 },
      { text: 'Exports are high-risk, so they bypass the decision cache and check at a version at least as new as the request. A removed user mid-export gets nothing.',
        question: 'What should be logged?', options: ['Who exported which workspace, when, and the size, with an alert on unusual volume', 'Nothing, to save storage', 'The full contents of the export'], answer: 0 },
      { text: 'Log the export event (not its contents) and alert on spikes. Summary for the review: "Resource-level authorization in the service, a scoped worker role, a fresh check before delivery, and audited exports with anomaly alerts." Four comments, each tied to a module of this course.' },
    ],
    hints: ['Entry point and asset, authorization, revocation, audit.'],
    explanation: 'A review uses the whole course: threat modeling finds the risky entry point, authorization placement fixes the check, consistency handles mid-flight revocation, and audit logging supports investigation.',
    skills: ['threat-modeling', 'authorization'],
  }),
  stepsEx({
    slug: 'worked-lab-jwt-rotation',
    title: 'Scheduling a signing key rotation',
    prompt: 'Interviewer: **"Access tokens live 15 minutes. Verifiers cache the public key set for up to 10 minutes. Plan rotating the signing key starting at 12:00."**',
    steps: [
      { text: 'At 12:00, publish the new key (`k2`) in the key set without signing with it.',
        question: 'When can the signer switch to k2?', options: ['12:10, after every verifier\'s cache has refreshed', '12:00, immediately', '12:15, once one full token lifetime has passed since 12:00'], answer: 0 },
      { text: 'Verifiers may hold a key set fetched at 11:59:59 until 12:09:59, so the switch waits for the 10-minute cache: k2 signs from 12:10, and k1 stops signing at exactly 12:10, leaving no gap.',
        question: 'Until when must k1 remain verifiable?', options: ['12:25: the last k1 token, signed just before 12:10, lives 15 minutes', '12:10', '12:15'], answer: 0 },
      { text: 'k1 verifies until at least 12:25, then it can be removed from the key set. The checks: no moment without a signer, no token that stops verifying before it expires, no key signing before it is published.',
        question: 'The old key leaked. What changes?', options: ['Switch as fast as caches allow and accept that some valid sessions are logged out', 'Nothing; keep the same schedule', 'Keep signing with k1 until 12:25'], answer: 0 },
      { text: 'For a leak, compress the schedule and accept logouts: stop accepting k1 early, because every minute it verifies is a minute stolen tokens work. Saying both schedules, and the cost of the emergency one, is the complete answer.' },
    ],
    hints: ['Publish, wait for caches, switch, verify one token lifetime longer.'],
    explanation: 'The four timestamps come straight from two numbers (cache time and token lifetime). The leak variant shows the trade-off between availability (no logouts) and exposure (stolen tokens still valid).',
    skills: ['secrets-management'],
  }),
  stepsEx({
    slug: 'worked-lab-redirect-chain',
    title: 'Checking a redirect chain hop by hop',
    prompt: 'An "import image from URL" request starts at `https://cdn.example.net/cat.png`. Walk the fetcher through the chain.',
    steps: [
      { text: 'Hop 0: parse the URL (https, port 443, no credentials), resolve `cdn.example.net` to `93.184.216.34`, which is public. Fetch from exactly that address.',
        question: 'The response is `302 Location: /img/cat-large.png`. What does the fetcher do?', options: ['Resolve the relative location against the current URL, re-resolve the host, and run every check again', 'Follow it without checks because it is the same host', 'Fail: redirects are never allowed'], answer: 0 },
      { text: 'Hop 1: `https://cdn.example.net/img/cat-large.png`. Same host, but DNS is resolved again; this time it returns `10.0.0.12`.',
        question: 'What happens now?', options: ['Refuse with "private ip" before connecting', 'Connect, since the same host already passed its check on hop 0', 'Retry the first address'], answer: 0 },
      { text: 'The fetch stops with `private ip` at hop 1 and nothing internal is contacted. This is DNS rebinding: a name that answered public first and internal next. Re-resolving and re-checking every hop is what caught it.',
        question: 'What else should the system do with this event?', options: ['Log the rejection and alert on repeated private-address rejections', 'Silently return a placeholder image and forget the request ever happened', 'Add the address to an allowlist'], answer: 0 },
      { text: 'Log the rejection with the URL and reason; repeated ones are probes or misconfigurations worth a look. And the network layer, an egress proxy that cannot reach `10.0.0.0/8`, would have blocked the connection even if this check had a bug.' },
    ],
    hints: ['Every hop is a new request.'],
    explanation: 'The example exercises the whole fetcher contract: parse, resolve, check, pin, re-resolve on each hop, stop before connecting, and log. The closing line restates why the network layer comes first in the design.',
    skills: ['threat-modeling', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-lab-access-review',
    title: 'Running a usage-driven access review',
    prompt: 'Quarterly review. Grants: Ana `prod-db-admin` (writes last week), Ben `prod-db-admin` (only reads in 90 days), Dee `support-console` (last used 200 days ago), Gus `support-console` (left the company), Eli `prod-db-admin` (granted 10 days ago, not used yet).',
    steps: [
      { text: 'Apply the strongest rule first: people who left lose everything.',
        question: 'What happens to Gus?', options: ['Revoke: he is no longer active', 'Keep: he used it recently, so it is still needed', 'Recertify next quarter'], answer: 0 },
      { text: 'Gus is revoked regardless of usage. Next, grants unused for the whole window are revoked, unless they are too new to judge.',
        question: 'What about Dee and Eli?', options: ['Revoke Dee (unused for months); keep Eli in the grace period', 'Revoke both', 'Keep both'], answer: 0 },
      { text: 'Dee loses the console; Eli\'s brand-new grant gets a grace period so a new joiner is not revoked before their first use.',
        question: 'Ben holds a write-capable role but only reads. What is the right call?', options: ['Downgrade him to a read-only role', 'Revoke all of his access', 'Promote him to a broader admin role'], answer: 0 },
      { text: 'Ben moves to read-only, and Ana keeps her role (if it was reviewed recently, otherwise she is recertified). The output is a short list each owner can act on in minutes, which is why usage-driven reviews actually get done.' },
    ],
    hints: ['Left the company, unused, over-privileged, due for review, keep.'],
    explanation: 'The rules apply in a fixed precedence, and each produces an action rather than a question for the owner. The grace period and the downgrade option are what keep reviews from causing collateral damage.',
    skills: ['authorization'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, worked]);
