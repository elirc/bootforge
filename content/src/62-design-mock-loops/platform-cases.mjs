// Case library, cases 10-12 (c16a, wave 15): a multi-tenant tracker, a public API with webhooks, and a URL
// shortener. Rebuilt from course 32's tracker and API-platform cases and course 30's shortener (both archived);
// their tested drills are reused by slug with take(). Each lesson follows the library template (workTheCase).
import { lesson, module_, quiz, writtenEx, stepsEx, estimateEx, retrieve } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { rubric, BAR, workTheCase, clarifySteps, take, arrange } from './_mock.mjs';
import tracker from '../32-system-design-crud-cases/saas-project-tracker.mjs';
import apiPlatform from '../32-system-design-crud-cases/api-platform.mjs';
import shortener from '../30-system-design-case-studies/url-shortener.mjs';

const M = 'platform-cases';

// ---------- Case 10: a multi-tenant project tracker ----------

const TRACKER_REVEAL = `

**After your attempt: what this answer had to cover**

#### Hidden requirements to surface

- No workspace may ever see another workspace's data, through the UI, the API or a search.
- Roles are per workspace: the same person can be an owner in one and a viewer in another.
- Plan limits (projects, members) cannot be bypassed by two requests at once or by the API.
- Invites are single-use and expire, and accepting one twice must not add the member twice.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "add workspace_id to the tables" | workspace_id on every row, composite foreign keys, and one repository that adds the filter |
| "check the user's role" | roles from the membership row of *this* workspace, through one policy function |
| "check the plan limit before creating" | the count and the insert in one transaction, so concurrent creates cannot both pass |
| "the big customer is fine" | per-tenant limits and a path to a dedicated database for the largest workspaces |

#### Common mistakes

- A handler that forgets \`WHERE workspace_id = ?\` once, leaking another tenant's tasks.
- A global role on the user instead of a role per membership.
- Answering 403 for another tenant's task id, which confirms that it exists.
- Counting projects in one request and inserting in another, so two creates exceed the limit.
`;

const trackerLesson = arrange(lesson('tracker', 'Case 10: a multi-tenant project tracker', `
## The prompt

**Interviewer:** "Design a multi-tenant project tracker, a small Jira for teams: workspaces with members and roles, projects and tasks, invites by email, an activity feed, and free and pro plans with limits."

**What you already know:** tenant scoping and policy functions are course 31's and the recap below links them; single-use tokens are auth-flows'. This case is about putting them together so that no code path can skip them.

**Recap.** Every tenant-owned row carries its tenant id, and one repository layer adds the filter, so no handler can forget it ([tenant scoping](/lesson/system-design-crud/multi-tenancy/tenant-scoping)). Authorization is a policy function, can(user, action, resource), called from one place ([authorization and quotas](/lesson/system-design-crud/multi-tenancy/authz-quotas)). The first item retrieves the first of these, and a later item in the lesson the second.

### Numbers (the interviewer's answer when you ask about scale)

50k workspaces with a median of 8 members (the largest has 5,000); 20M tasks; members perform about 40 actions a day each; reads outnumber writes about 10 to 1.

${workTheCase('tracker')}
`, [
  stepsEx({
    slug: 'clarify-tracker',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Design a multi-tenant project tracker with workspaces, roles, projects, tasks, invites, an activity feed and plan limits. Questions?"', [
      { options: ['What happens if a customer ever sees another workspace\'s tasks?', 'Should tasks support emoji reactions?', 'Which rich-text editor do we embed for task descriptions and comments?'], answer: 0,
        ask: 'What happens if a customer ever sees another workspace\'s tasks?',
        reply: 'That is the incident that ends enterprise deals. Isolation must hold for the UI, the API and search, with no exceptions.' },
      { options: ['Can tasks have subtasks?', 'Can one person belong to several workspaces with different roles?', 'Should the activity feed group events by day and show relative times?'], answer: 1,
        ask: 'Can one person belong to several workspaces with different roles?',
        reply: 'Yes, consultants often own one workspace and are viewers in three others. Roles are per workspace.' },
      { options: ['Free plans allow 2 projects: what if a script creates projects in parallel?', 'Do we offer a dark theme?', 'Which payment provider handles upgrades?'], answer: 0,
        ask: 'Free plans allow 2 projects: what if a script creates projects in parallel?',
        reply: 'Someone already did that and got 9 projects on the free plan. Limits must hold under concurrent requests and through the public API.' },
    ], '**What you surfaced:** absolute tenant isolation, roles per workspace, and plan limits that hold under concurrency. Ask about invites too (single-use, expiring), and you have the four rules the design hangs on.'),
    hints: ['Ask about isolation, identity across tenants, and limits under load.'],
    explanation: 'Isolation decides the schema and the repository, per-workspace roles decide the membership table, and concurrent limits decide where the check runs. Editors and themes decide nothing on the board.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-crud/multi-tenancy/tenant-scoped-repository', quiz({
    slug: 'retrieve-tracker-scope',
    title: 'One place for the tenant filter',
    tier: 'core',
    prompt: 'A new endpoint lists overdue tasks. Which design makes it impossible for that endpoint to return another workspace\'s tasks by accident?',
    options: [
      'Code review checks that every new query has WHERE workspace_id = ?, backed by a checklist in the PR template',
      'The endpoint calls a repository created for the session\'s workspace, which adds the filter to every query',
      'The UI only shows tasks from the current workspace',
      'Task ids are random UUIDs, so nobody can guess another workspace\'s ids and request them through the API',
    ],
    answer: 1,
    hints: ['Which option still holds for the endpoint someone writes next year?'],
    explanation: 'A repository bound to one workspace makes the filter structural: the endpoint cannot even express an unscoped query. Review and UI filtering rely on every person getting it right every time; random ids hide rows but do not stop a query from returning them.',
    skills: ['multi-tenancy'],
  })),
  estimateEx({
    slug: 'est-tracker-activity',
    title: 'Estimate the activity feed volume',
    tier: 'core',
    prompt: 'From the numbers in the lesson: 50k workspaces with a median of 8 members, each performing about 40 actions a day, and every action writes one activity event. **Estimate the activity events written per day.**',
    unit: 'events/day',
    answer: 16000000,
    chain: '- 50,000 workspaces × 8 members = 400,000 members\n- × 40 actions = 16M activity events a day\n- 16M / 86,400 s ≈ 185 writes/s on average',
    decides: 'One database handles it with an index on (workspace_id, created_at) and keyset pagination for the feed; older activity is archived by partition, and the 5,000-member workspace is the one to watch.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-tracker',
    title: 'Draw the tracker',
    tier: 'core',
    prompt: 'Draw the tracker with the parts below (not every part belongs). Every query goes through a tenant-scoped repository, and handlers never query the database directly. Invite emails leave through a queue, so creating an invite never waits on the email provider. Nothing queries across workspaces without the filter.',
    parts: [['user', 'client', 'Browser'], ['api', 'service', 'Tracker API'], ['repo', 'service', 'Tenant-scoped repository'], ['db', 'db', 'Tracker DB (workspace_id on every row)'],
      ['jobs', 'queue', 'Job queue'], ['mailer', 'worker', 'Invite mailer'], ['mail', 'third-party', 'Email provider'], ['admin', 'service', 'Unscoped admin query service']],
    constraints: [
      { rule: 'edge', from: 'api', to: 'repo', label: 'Every query goes through the tenant-scoped repository' },
      { rule: 'noEdge', from: 'api', to: 'db', label: 'Handlers never query the database directly' },
      { rule: 'edge', from: 'repo', to: 'db', label: 'The repository adds the workspace filter' },
      { rule: 'noPath', from: 'api', to: 'mail', mode: 'sync', label: 'Creating an invite never waits on the email provider' },
      { rule: 'path', from: 'api', to: 'mail', label: 'Invite emails still reach the provider' },
      { rule: 'absent', node: 'admin', label: 'Nothing queries across workspaces without the filter' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['user', 'api', 'repo', 'db', 'jobs', 'mailer', 'mail'], flows: [
      ['user', 'api', 'sync', 'request with session'], ['api', 'repo', 'sync', 'repo for this workspace'],
      ['repo', 'db', 'sync', 'WHERE workspace_id = ?'], ['api', 'jobs', 'async', 'enqueue invite email'],
      ['jobs', 'mailer', 'async', 'consume'], ['mailer', 'mail', 'sync', 'send invite']] },
    hints: ['Put the tenant filter where nobody can route around it.'],
    explanation: 'Isolation is a property of the architecture, not of each handler: the API only reaches data through a repository bound to the session\'s workspace, which adds the filter (or relies on row-level security). Invite emails go through a queue, so a slow provider never slows the request. An admin service that queries across tenants is exactly the path that leaks; support tooling goes through the same scoping, with audited impersonation.',
    skills: ['system-design', 'multi-tenancy'],
  }),
  quiz({
    slug: 'api-tracker',
    title: 'API and data model: someone else\'s task',
    prompt: 'A user in workspace `acme` requests `GET /workspaces/acme/tasks/42`, but task 42 belongs to `globex`. What should the API answer, and why?',
    options: [
      '403 Forbidden, because the user is signed in but is not a member of the globex workspace that owns task 42',
      '404 Not Found, because inside acme there is no task 42, and a 403 would confirm it exists elsewhere',
      '200 with an empty body, so the client does not show an error message',
      '400 Bad Request, because the workspace named in the URL does not match the workspace stored on the task row',
    ],
    answer: 1,
    hints: ['What does a 403 tell an attacker who is guessing ids?'],
    explanation: 'The repository looks for task 42 *within acme*, finds nothing, and the honest answer is 404. A 403 would leak that task 42 exists in another tenant, which is an information disclosure; 200 or 400 would hide a real "not found" from the client.',
    skills: ['api-design', 'multi-tenancy'],
  }),
  take(tracker, 'output-cross-tenant-fk'),
  take(tracker, 'create-project-limited', { schema: true, tier: 'core' }),
  retrieve('system-design-crud/multi-tenancy/policy-functions', take(tracker, 'authorize-member', { schema: true })),
  retrieve('design-follow-ups/scale/whale-tenant', stepsEx({
    slug: 'followups-tracker',
    title: 'Three follow-ups: whale tenant, change, operability',
    prompt: 'Three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, whale tenant.** "Our 5,000-member customer runs reports that slow everyone down."',
        question: 'What is the first containment?',
        options: ['Per-tenant limits on expensive queries and jobs', 'Buy a database twice the size and keep everything else exactly as it is', 'Ban reports for large customers'], answer: 0 },
      { text: 'Bound what one tenant can take: rate limits and concurrency caps per workspace for reports and exports, heavy reports moved to a replica or a reporting store, and a tenant-level dashboard that shows who is consuming what. **Follow-up 2, change.** "An enterprise customer wants their own database."',
        question: 'What makes that possible without forking the code?',
        options: ['A tenant-to-database routing table behind the repository', 'A separate copy of the app per enterprise, deployed and upgraded on its own schedule', 'Separate tables with a prefix per tenant'], answer: 0 },
      { text: 'Because every query already goes through a repository that knows the workspace, routing it to a dedicated database is one lookup; moving the tenant is a backfill plus a short write freeze for that workspace only. **Follow-up 3, operability.** "How would you notice a cross-tenant leak before a customer does?"',
        question: 'What signal catches it?',
        options: ['A canary tenant whose data must never appear elsewhere', 'CPU on the API servers', 'The number of 404 responses per hour on the task and project endpoints'], answer: 0 },
      { text: 'Seed a canary workspace with unique marker records and alert if any marker shows up in another tenant\'s responses, search index or exports; add a lint (or tests) that fails any query without the tenant filter. Leaks are silent, so you need a positive signal.' },
    ],
    hints: ['Contain the whale, route by tenant, and make leaks visible.'],
    explanation: 'Whale-tenant answers contain one customer with limits and isolation; change answers reuse the seam you already have (the repository); operability answers make a silent failure loud.',
    skills: ['system-design', 'senior-signals'],
  })),
  writtenEx({
    slug: 'written-tracker-mock',
    title: 'Mock: the full tracker answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Design a multi-tenant project tracker: workspaces with members and roles, projects and tasks, invites by email, an activity feed, and free and pro plans with limits. You have 45 minutes."**\n\nWrite the answer you would give, in 10 to 14 sentences: requirements (including the ones I did not say), numbers, data model, isolation, authorization, plan limits, the activity feed, and what you would deep-dive next.',
    starter: 'Requirements (stated and hidden):\n\nNumbers:\n\nData model:\n\nIsolation:\n\nAuthorization:\n\nPlan limits:\n\nActivity feed:\n\nNext deep dive:\n',
    solution:
      'Requirements: workspaces, members with roles, projects, tasks, invites, an activity feed and plan limits, plus the unstated rules: absolute isolation between workspaces, roles per workspace, limits that hold under concurrency and through the API, and single-use expiring invites.\n' +
      'Numbers: 50k workspaces with a median of 8 members gives about 16M activity events a day, roughly 185 writes a second, which one database handles; the 5,000-member workspace is the outlier to design around.\n' +
      'Data model: workspaces with a plan; users; memberships (workspace, user, role) as the only place roles live; projects keyed by (workspace_id, id); tasks with workspace_id and a composite foreign key to their project; activity rows; invites with a hashed token and an expiry.\n' +
      'Isolation: every handler gets a repository bound to the session\'s workspace that adds the filter to every query, and another tenant\'s id answers 404, not 403.\n' +
      'Authorization: one policy function can(member, action, resource) reads the role from this workspace\'s membership row.\n' +
      'Plan limits: the count and the insert run in one transaction, so two concurrent creates cannot both pass.\n' +
      'Activity feed: written in the same transaction as the change and paged by keyset on (workspace_id, created_at, id).\n' +
      'Next deep dive: containing the largest workspace with per-tenant limits, and routing enterprise tenants to their own database behind the same repository.',
    rubric: rubric([
      ['mid-hidden-requirements', 'Mid bar: Surfaces the unstated rules: absolute isolation, roles per workspace, limits under concurrency, single-use invites.'],
      ['mid-scoped-repository', 'Mid bar: Puts workspace_id on every row and enforces the filter in one repository (or row-level security).'],
      ['mid-memberships', 'Mid bar: Stores roles on the membership row and checks them through one policy function.'],
      ['mid-limit-tx', 'Mid bar: Checks the plan limit in the same transaction as the create.'],
      ['senior-not-found', 'Senior bar: Answers 404 for another tenant\'s ids and explains why not 403.'],
      ['senior-whale', 'Senior bar: Names the largest workspace as the scaling risk, with per-tenant limits and a dedicated-database path.'],
      ['senior-leak-signal', 'Senior bar: Adds a way to detect a cross-tenant leak (a canary tenant or a lint on unscoped queries).'],
    ]),
    hints: ['Organize around isolation first: where the filter lives, where roles live, and where limits are checked.'],
    explanation: 'A strong tracker answer makes isolation structural (scoped repository, composite keys) and puts each rule in one place: roles on memberships, limits in the create transaction. The senior moves are the 404 convention, a plan for the whale tenant, and a positive signal for leaks.' + BAR + TRACKER_REVEAL,
    skills: ['system-design', 'multi-tenancy'],
  }),
  writtenEx({
    slug: 'explain-tracker-limits',
    title: 'Explain it back: limits in the create transaction',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why is the free plan\'s project limit checked in the same transaction as the insert, and what goes wrong if it is checked first in a separate query?',
    solution: 'A separate count is check-then-act: two concurrent creates both see 1 of 2 projects and both insert, so a script gets 9 projects on a free plan. Counting and inserting in one transaction under a write lock makes the second request see the first project and get "plan limit reached".',
    rubric: rubric([
      ['why', 'Gives the why: a separate count races (check-then-act) under concurrent creates.'],
      ['one-tx', 'Counts and inserts in one transaction (write lock, or serializable).'],
      ['outcome', 'Says the second concurrent request is refused with a limit error.'],
    ]),
    hints: ['Two requests, one millisecond apart, both read the count.'],
    explanation: 'Plan limits are quotas, and quotas are only real where they are enforced atomically. In SQLite a BEGIN IMMEDIATE takes the write lock before the count; in Postgres a row lock on the workspace or a serializable transaction does the same job.',
    skills: ['concurrency'],
  }),
]), ['retrieve-tracker-scope', 'clarify-tracker']);

// ---------- Case 11: a public API with outgoing webhooks ----------

const WEBHOOKS_REVEAL = `

**After your attempt: what this answer had to cover**

#### Hidden requirements to surface

- Customer endpoints are slow or down: deliveries retry with backoff for hours, then go dead, and customers can redrive them.
- Receivers must be able to verify that a webhook came from us and reject replays.
- Delivery is at least once, so every payload carries an event id the receiver dedupes on.
- One customer's broken endpoint or busy integration must not delay everyone else's deliveries or API calls.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "POST the event to the customer's URL" | a delivery log row per (event, subscription), sent by workers, never from the request |
| "retry on failure" | exponential backoff with a cap and jitter, a dead state after N attempts, and a redrive button |
| "use HTTPS" | an HMAC signature over timestamp and body, with a tolerance window against replays |
| "rate limit the API" | per-key limits with 429 and Retry-After, and per-subscription concurrency for deliveries |

#### Common mistakes

- Sending the webhook inline in the request that caused the event.
- Retrying forever with no dead state, so a dead endpoint grows an unbounded queue.
- Signing only the body, so a captured request can be replayed later.
- Storing API keys in plain text instead of hashed with a visible prefix.
`;

const webhooksLesson = arrange(lesson('webhooks', 'Case 11: a public API with webhooks', `
## The prompt

**Interviewer:** "Design the public API and outgoing webhooks for our SaaS: customers get API keys and call our REST API, and they subscribe to events such as \`order.created\`, which we deliver to their URL."

**What you already know:** receiving webhooks and provider rate limits are course 42's; signing outgoing webhooks is course 31's and the recap below links it. This case is the sending side: a delivery system that survives other people's outages.

**Recap.** Outgoing webhooks are signed with an HMAC over a timestamp and the body, so receivers can verify the sender and reject replays ([webhooks and jobs](/lesson/system-design-crud/side-effects/webhooks-jobs)). The first code item retrieves it from the receiver's side.

### Numbers (the interviewer's answer when you ask about scale)

10k webhook subscriptions; 5M events a day, each matching about 1.5 subscriptions; at any moment about 2% of customer endpoints are down; deliveries retry for up to 24 hours.

${workTheCase('webhooks')}
`, [
  stepsEx({
    slug: 'clarify-webhooks',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Design our public API and outgoing webhooks: API keys, a REST API, and event subscriptions delivered to customer URLs. Questions?"', [
      { options: ['Should the developer docs have a dark mode?', 'What happens when a customer\'s endpoint is down for hours?', 'Do we publish SDKs for Python, Ruby and Go on day one, or only JavaScript?'], answer: 1,
        ask: 'What happens when a customer\'s endpoint is down for hours?',
        reply: 'It happens daily. We must keep trying for a day without hammering them, then stop, and let them redrive once they are fixed.' },
      { options: ['How do customers know a webhook really came from us?', 'Can event names use dots or slashes?', 'Which logo goes in the portal?'], answer: 0,
        ask: 'How do customers know a webhook really came from us?',
        reply: 'Today they cannot. Security reviews keep flagging it: they want to verify the sender and reject old requests replayed by an attacker.' },
      { options: ['Is the API versioned by URL or header?', 'Should the portal show a usage chart with daily totals per API key and endpoint?', 'Can one customer\'s heavy integration slow down everyone else?'], answer: 2,
        ask: 'Can one customer\'s heavy integration slow down everyone else?',
        reply: 'It did last month: one integration polled us 200 times a second and another customer\'s dead endpoint backed up every delivery. Each must be contained.' },
    ], '**What you surfaced:** retries with a dead state and redrive, signed webhooks with replay protection, and isolation between customers on both the API and deliveries. Ask whether a webhook can arrive twice (yes, so payloads carry an event id), and you have all four rules.'),
    hints: ['Ask about the receiver\'s failures, trust, and noisy neighbours.'],
    explanation: 'Outages decide the delivery log and retry policy, trust decides the signature, and noisy neighbours decide per-key and per-subscription limits. Docs styling decides nothing.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-crud/side-effects/sign-webhooks', take(apiPlatform, 'verify-webhook', {
    tier: 'core',
    explanation: 'The receiver recomputes the HMAC over `t + "." + body` and compares in constant time, and the timestamp window rejects a captured request replayed later. Tampering with the body, the secret or the timestamp fails, and so does a stale request with a valid signature. The strict header format matters: a lenient parser is where signature bypasses come from.',
  })),
  estimateEx({
    slug: 'est-webhooks-rate',
    title: 'Estimate the delivery rate',
    tier: 'core',
    prompt: 'From the numbers in the lesson: 5M events a day, each matching about 1.5 subscriptions. **Estimate the average webhook deliveries per second**, before retries.',
    unit: 'deliveries/s',
    answer: 87,
    chain: '- 5,000,000 × 1.5 = 7.5M deliveries a day\n- 7.5M / 86,400 s ≈ 87 deliveries/s\n- With 2% of endpoints down and retries for a day, the retry backlog is a few hundred thousand rows',
    decides: 'Throughput is modest, so a delivery-log table and a worker pool are enough; the design problem is slow and dead receivers (timeouts, per-subscription concurrency, a dead state), not raw volume.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-webhooks',
    title: 'Draw the webhook platform',
    tier: 'core',
    prompt: 'Draw the platform with the parts below (not every part belongs). An event is saved with the change that caused it before any delivery exists. Workers deliver from a delivery log and record every attempt; no product request waits on a customer endpoint. Customers inspect and redrive deliveries through the public API.',
    parts: [['app', 'service', 'Product services'], ['appdb', 'db', 'Product DB + outbox'], ['deliverylog', 'db', 'Delivery log'], ['workers', 'worker', 'Delivery workers'],
      ['receiver', 'third-party', 'Customer endpoint'], ['portal', 'client', 'Developer portal'], ['api', 'service', 'Public API'], ['inline', 'service', 'Inline sender in the request handler']],
    constraints: [
      { rule: 'before', from: 'app', first: 'appdb', then: 'deliverylog', label: 'An event is saved with its change before any delivery exists' },
      { rule: 'edge', from: 'workers', to: 'receiver', label: 'Workers call the customer endpoint' },
      { rule: 'noPath', from: 'app', to: 'receiver', mode: 'sync', label: 'No product request waits on a customer endpoint' },
      { rule: 'edge', from: 'workers', to: 'deliverylog', label: 'Every attempt is recorded in the delivery log' },
      { rule: 'edge', from: 'portal', to: 'api', label: 'Customers use the public API from the portal' },
      { rule: 'path', from: 'api', to: 'deliverylog', label: 'The API can inspect and redrive deliveries' },
      { rule: 'absent', node: 'inline', label: 'Nothing sends webhooks inline' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['app', 'appdb', 'deliverylog', 'workers', 'receiver', 'portal', 'api'], flows: [
      ['app', 'appdb', 'sync', 'change + outbox event'], ['appdb', 'deliverylog', 'async', 'fan out to matching subscriptions'],
      ['workers', 'deliverylog', 'sync', 'claim due rows, record attempts'], ['workers', 'receiver', 'sync', 'POST signed payload, 10 s timeout'],
      ['portal', 'api', 'sync', 'list and redrive'], ['api', 'deliverylog', 'sync', 'redrive dead deliveries']] },
    hints: ['Follow an event from the change that caused it to a customer endpoint that is down.'],
    explanation: 'The outbox guarantees an event exists exactly when its change committed. Fan-out writes one delivery row per matching subscription, and workers own everything slow: signing, a short timeout, backoff, and a dead state after N attempts, each attempt recorded. The public API reads the same log, so customers can see failures and redrive them once their endpoint is fixed.',
    skills: ['system-design', 'background-jobs'],
  }),
  quiz({
    slug: 'api-webhooks',
    title: 'API and data model: storing API keys',
    prompt: 'Customers create API keys in the portal and paste them into their integrations. How should the platform store and show them?',
    options: [
      'Store the key in plain text so support can read it back to a customer who lost it, which saves a rotation',
      'Show it once; store a hash plus a short visible prefix to identify it; rate-limit per key',
      'Encrypt it with a key in the app config so it can be decrypted and shown again later in the portal',
      'Store nothing and derive each key from the customer id with a secret salt',
    ],
    answer: 1,
    hints: ['If the database leaks, what can an attacker do with what you stored?'],
    explanation: 'An API key is a password for a program: show it once, store only a hash (a fast hash is fine for long random keys), and keep a visible prefix like `sk_live_3f9a` so customers and support can tell keys apart. Plain text and reversible encryption both turn a database leak into account takeover; derived keys cannot be rotated one at a time.',
    skills: ['security'],
  }),
  take(apiPlatform, 'output-backoff'),
  take(apiPlatform, 'redrive-dead', {
    schema: true,
    tier: 'core',
    explanation: 'Redrive is a customer-facing button on top of the delivery log: resetting attempts gives the redriven deliveries a full retry budget again, and keeping the attempt rows means support can still see why they died. It touches only this subscription\'s dead rows, so one customer\'s redrive never re-sends anyone else\'s events.',
  }),
  retrieve('design-follow-ups/failure/failure-walk', stepsEx({
    slug: 'followups-webhooks',
    title: 'Three follow-ups: failure, scale, change',
    prompt: 'Three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, failure.** "Our largest customer\'s endpoint is down for 6 hours and they receive 30% of all events."',
        question: 'What protects everyone else?',
        options: ['Per-subscription concurrency caps and timeouts', 'More delivery workers until the backlog drains, so that customer is not delayed', 'Pausing all deliveries until they recover'], answer: 0 },
      { text: 'A dead endpoint turns into slow timeouts that occupy workers. Cap in-flight deliveries per subscription, keep timeouts short, and back off that subscription as a whole (a circuit per endpoint), so other customers\' deliveries keep flowing; their backlog drains gradually when they recover. **Follow-up 2, scale.** "An integration polls GET /orders 200 times a second."',
        question: 'What is the first move?',
        options: ['Per-key rate limits with 429 and Retry-After, then offer webhooks', 'Scale the API horizontally until it can absorb every customer\'s polling load', 'Block the customer'], answer: 0 },
      { text: 'A per-key token bucket answers 429 with Retry-After, which well-behaved clients honour; then talk to the customer, because a webhook subscription replaces most polling. **Follow-up 3, change.** "We need to change the payload shape of order.created."',
        question: 'How do existing receivers keep working?',
        options: ['Pin a payload version per subscription; opt in to the new one', 'Change it for everyone on a date announced a month ahead in the changelog', 'Send both shapes in every payload'], answer: 0 },
      { text: 'Each subscription stores the payload version it was created with, and delivery renders that version; new subscriptions get the new shape, and existing ones migrate when the customer flips a setting. Old versions are retired only after usage drops to zero.' },
    ],
    hints: ['Contain the dead endpoint, limit the noisy key, and version the payload per subscription.'],
    explanation: 'A failure walk asks what each failure does to everyone else; scale answers protect the shared API per key; change answers keep existing integrations working by pinning a version.',
    skills: ['system-design', 'senior-signals'],
  })),
  writtenEx({
    slug: 'written-webhooks-mock',
    title: 'Mock: the full webhook platform answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Design the public API and outgoing webhooks for our SaaS: API keys, a REST API, and event subscriptions delivered to customer URLs. You have 45 minutes."**\n\nWrite the answer you would give, in 10 to 14 sentences: requirements (including the ones I did not say), numbers, API keys and limits, the event path, delivery and retries, signatures, and what you would deep-dive next. Assume 5M events a day and 10k subscriptions.',
    starter: 'Requirements (stated and hidden):\n\nNumbers:\n\nAPI keys and limits:\n\nEvent path:\n\nDelivery and retries:\n\nSignatures:\n\nNext deep dive:\n',
    solution:
      'Requirements: API keys, a REST API, and webhook subscriptions, plus the unstated rules: endpoints fail for hours so deliveries retry and then go dead with a redrive, receivers verify the sender and reject replays, delivery is at least once with an event id, and one customer must not slow the others.\n' +
      'Numbers: 5M events a day at 1.5 subscriptions each is about 87 deliveries a second, with a retry backlog of a few hundred thousand rows when 2% of endpoints are down.\n' +
      'API keys and limits: keys are shown once and stored hashed with a visible prefix; each key has a token bucket by plan, answering 429 with Retry-After.\n' +
      'Event path: product services write the event in the same transaction as the change (outbox), and a fan-out step inserts one delivery row per matching subscription, unique on (event, subscription).\n' +
      'Delivery and retries: workers claim due rows, POST with a 10-second timeout, record every attempt, and on failure schedule the next attempt with capped exponential backoff and jitter; after the last attempt the row is dead, and the customer can redrive it from the portal.\n' +
      'Signatures: each request carries t=<timestamp>,v1=HMAC(secret, t + "." + body), and receivers reject a bad signature or a timestamp outside five minutes.\n' +
      'Next deep dive: isolating a dead high-volume endpoint with per-subscription concurrency caps, and pinning payload versions per subscription.',
    rubric: rubric([
      ['mid-hidden-requirements', 'Mid bar: Surfaces the unstated rules: retries then dead with redrive, signatures with replay protection, at-least-once with event ids, isolation between customers.'],
      ['mid-delivery-log', 'Mid bar: Delivers from a delivery log through workers, never inline in the request.'],
      ['mid-backoff-dead', 'Mid bar: Retries with capped exponential backoff and a dead state after N attempts.'],
      ['mid-signature', 'Mid bar: Signs with an HMAC over a timestamp and the body, and receivers check a tolerance window.'],
      ['senior-outbox', 'Senior bar: Writes the event in the same transaction as the change, so no event is lost or invented.'],
      ['senior-isolation', 'Senior bar: Contains a dead or slow endpoint with per-subscription concurrency and timeouts, and a noisy integration with per-key limits.'],
      ['senior-versioning', 'Senior bar: Pins payload versions per subscription so shape changes do not break receivers.'],
    ]),
    hints: ['Organize around the delivery log: how rows get there, how workers treat them, and how customers see them.'],
    explanation: 'A strong answer treats deliveries as data: rows in a log, created with the change, worked by retrying workers, visible to the customer. The senior moves are the outbox at the start, isolation for the endpoint that is down, and versioned payloads.' + BAR + WEBHOOKS_REVEAL,
    skills: ['system-design', 'background-jobs'],
  }),
  writtenEx({
    slug: 'explain-webhooks-log',
    title: 'Explain it back: the delivery log',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why are outgoing webhooks rows in a delivery log worked by retrying workers, instead of a POST from the request that caused the event?',
    solution: 'Customer endpoints are slow and often down, so a POST in the request would slow our API and lose the event when it fails. A delivery row per subscription is retried with backoff, recorded per attempt, marked dead after N tries, and redriven by the customer, so nothing is lost and one dead endpoint never blocks a request.',
    rubric: rubric([
      ['why', 'Gives the why: receivers are slow or down, which must not slow requests or lose events.'],
      ['log-retries', 'Uses a delivery row per subscription, retried with backoff and recorded per attempt.'],
      ['dead-redrive', 'Marks deliveries dead after N attempts and lets the customer redrive them.'],
    ]),
    hints: ['What happens to the event when the POST fails, in each design?'],
    explanation: 'The log turns a fragile network call into durable state that workers can retry, operators can inspect and customers can redrive. Signatures and event ids then make at-least-once delivery safe for the receiver.',
    skills: ['background-jobs'],
  }),
]), ['verify-webhook', 'clarify-webhooks']);

// ---------- Case 12: a URL shortener with click counts ----------

const SHORTENER_REVEAL = `

**After your attempt: what this answer had to cover**

#### Hidden requirements to surface

- Redirects dominate (about 100 for every link created) and must be fast everywhere, so the redirect path stays tiny and cached.
- Short codes never repeat, and private links must not be guessable.
- Links can expire or be disabled, and an expired link answers 410, not a redirect.
- Click counting must never slow down or break a redirect.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "hash the URL for the code" | counter blocks leased per server (or random codes with a collision check), with the trade-off stated |
| "use a database" | a cache and the edge in front, sized from the read rate, with invalidation on edit and expiry |
| "count clicks in the table" | clicks emitted as events and aggregated off the path |
| "301 redirect" | 302 when links can change or need analytics, 301 only for permanent links |

#### Common mistakes

- One central counter call per new link, which becomes the bottleneck.
- Incrementing a click counter row on every redirect.
- 301 for editable links, so browsers cache the old target forever.
- Sequential codes for private links, so anyone can enumerate them.
`;

const shortenerLesson = arrange(lesson('shortener', 'Case 12: a URL shortener with click counts', `
## The prompt

**Interviewer:** "Design a URL shortener for our marketing team and our customers: create short links, redirect fast, and show click counts."

**What you already know:** caching and the read/write ratio are course 29's; the recap below links them. The shortener is the classic warm-up case, and here it doubles as practice in keeping a hot path tiny.

**Recap.** Requirements and the read/write ratio come before any box, because they decide where effort goes ([requirements](/lesson/system-design-fundamentals/requirements-estimation/requirements)). Caches sit as close to the reader as possible, with the key and the invalidation decided up front ([replicas and caches](/lesson/system-design-fundamentals/scaling-reads/replicas-caches)). The first item retrieves the first of these, and a later item in the lesson the second.

### Numbers (the interviewer's answer when you ask about scale)

10M new links a month; 1B redirects a month, with a peak of about 5 times the average; links are kept 5 years.

${workTheCase('shortener')}
`, [
  stepsEx({
    slug: 'clarify-shortener',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Design a URL shortener: create short links, redirect fast, show click counts. Questions?"', [
      { options: ['Can users pick their own custom alias, like /spring-sale?', 'How many redirects do we serve for each link created?', 'Should the dashboard show a world map of clicks by country and city?'], answer: 1,
        ask: 'How many redirects do we serve for each link created?',
        reply: 'About a hundred. Links are created a few at a time and clicked millions of times, from everywhere, and a slow redirect costs the marketing team conversions.' },
      { options: ['Can links expire or be switched off?', 'Which font does the dashboard use?', 'Should codes avoid letters that look alike?'], answer: 0,
        ask: 'Can links expire or be switched off?',
        reply: 'Yes: campaign links expire, and abuse reports disable links immediately. A disabled link must stop working everywhere.' },
      { options: ['Do we export clicks as CSV?', 'Is it fine if counting clicks occasionally slows a redirect?', 'Can a customer\'s private link be found by guessing codes, or must codes be unguessable?'], answer: 2,
        ask: 'Can a customer\'s private link be found by guessing codes, or must codes be unguessable?',
        reply: 'Private links must not be guessable. Marketing links can be anything short.' },
    ], '**What you surfaced:** a 100:1 read-heavy hot path, links that expire or get disabled, and unguessable private codes. Ask whether click counting may slow a redirect (never), and you have all four rules.'),
    hints: ['Ask about the ratio, the lifecycle of a link, and who must not find it.'],
    explanation: 'The ratio decides the cache, the lifecycle decides invalidation and 410s, and guessability decides how codes are generated. Fonts and maps decide nothing.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-fundamentals/requirements-estimation/requirements-first', quiz({
    slug: 'retrieve-shortener-ratio',
    title: 'The first question',
    tier: 'core',
    prompt: 'You have two minutes into the shortener round. Which question shapes the design most, before you draw anything?',
    options: [
      'Which database the team already runs',
      'How reads compare with writes, and how fast a redirect must be',
      'Whether the service should be written in Go or Node',
      'How the short codes should look, letters only or letters and digits, and how long they may be',
    ],
    answer: 1,
    hints: ['Which answer decides where the effort goes?'],
    explanation: 'A 100:1 read-heavy service with a latency target is designed around its read path: cache, edge, tiny redirect handler. Code format matters later; the database and language follow from the requirements, not the other way round.',
    skills: ['system-design'],
  })),
  estimateEx({
    slug: 'est-shortener-peak',
    title: 'Estimate peak redirects',
    tier: 'core',
    prompt: 'From the numbers in the lesson: 1B redirects a month, with a peak of about 5 times the average. **Estimate peak redirects per second.**',
    unit: 'redirects/s',
    answer: 1900,
    chain: '- A month is about 2.6M seconds\n- 1,000,000,000 / 2,600,000 ≈ 385 redirects/s on average\n- × 5 at peak ≈ 1,900 redirects/s',
    decides: 'A cache in front of the database absorbs this easily and the database sees only misses; and 10M links a month for 5 years is 600M codes, so 6 base62 characters (57 billion codes) leave plenty of room.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-shortener',
    title: 'Draw the shortener',
    tier: 'core',
    prompt: 'Draw the shortener with the parts below (not every part belongs). Redirects read the link cache first and fall back to the database on a miss. Every redirect emits a click event, and counting clicks never slows a redirect. Editing, expiring or disabling a link invalidates the cache.',
    parts: [['browser', 'client', 'Browser'], ['edge', 'cdn', 'Edge / CDN'], ['redirect', 'service', 'Redirect service'], ['cache', 'cache', 'Link cache'],
      ['linkdb', 'db', 'Links DB'], ['clicks', 'queue', 'Click events'], ['counter', 'worker', 'Click aggregator'], ['create', 'service', 'Create-link API'],
      ['counterrow', 'db', 'Click counter row updated per redirect']],
    constraints: [
      { rule: 'edge', from: 'redirect', to: 'cache', label: 'Redirects read the link cache first' },
      { rule: 'edge', from: 'redirect', to: 'linkdb', label: 'A cache miss falls back to the links database' },
      { rule: 'path', from: 'redirect', to: 'clicks', label: 'Every redirect emits a click event' },
      { rule: 'noPath', from: 'redirect', to: 'counter', mode: 'sync', label: 'Counting clicks never slows a redirect' },
      { rule: 'cacheInvalidated', label: 'Editing or expiring a link invalidates the cache' },
      { rule: 'absent', node: 'counterrow', label: 'No counter row is updated on the redirect path' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['browser', 'edge', 'redirect', 'cache', 'linkdb', 'clicks', 'counter', 'create'], flows: [
      ['browser', 'edge', 'sync', 'GET /abc123'], ['edge', 'redirect', 'sync', 'edge miss'], ['redirect', 'cache', 'sync', 'lookup code'],
      ['redirect', 'linkdb', 'sync', 'on miss'], ['redirect', 'clicks', 'async', 'click event'], ['clicks', 'counter', 'async', 'consume'],
      ['counter', 'linkdb', 'sync', 'write daily rollups'], ['create', 'linkdb', 'sync', 'insert code'], ['create', 'cache', 'async', 'invalidate on edit or expiry']] },
    hints: ['Keep the redirect to one cache read and one fire-and-forget event.'],
    explanation: 'The redirect path is a cache read (a database read on a miss) and an asynchronous click event, nothing else, so it stays fast at 1,900 a second. The aggregator turns events into rollups off the path. Any change to a link invalidates its cache entry, which is how an abuse takedown or an expiry takes effect at once; a counter row updated per redirect would turn every popular link into a hot row.',
    skills: ['system-design', 'caching'],
  }),
  quiz({
    slug: 'api-shortener',
    title: 'API and data model: which redirect status?',
    prompt: 'Marketing edits a campaign link\'s target every week and wants accurate click counts. Which status should `GET /abc123` return?',
    options: [
      '301 Moved Permanently, because browsers cache it, so repeat visitors skip our servers and we do less work',
      '302 Found, because browsers do not cache it, so edits apply and every click is counted',
      '200 with an HTML page that redirects with JavaScript after one second',
      '404 Not Found, then the browser looks the link up through the public API with a second request',
    ],
    answer: 1,
    hints: ['What does a browser remember after a 301?'],
    explanation: 'A 301 is cached by browsers, so a later edit never reaches people who clicked before, and their repeat clicks never reach you to be counted. A 302 keeps every click on your servers (still served from your cache), which is what editable links with analytics need. An expired link answers 410 Gone.',
    skills: ['http'],
  }),
  retrieve('system-design-fundamentals/scaling-reads/cache-tiers-and-cdn', take(shortener, 'output-lru-trace')),
  take(shortener, 'block-allocator', { tier: 'core' }),
  take(shortener, 'resolve-record'),
  retrieve('design-follow-ups/scale/cheap-steps-first', stepsEx({
    slug: 'followups-shortener',
    title: 'Three follow-ups: scale, failure, operability',
    prompt: 'Three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, scale.** "Redirects grow tenfold, to about 19,000 a second at peak."',
        question: 'What is the first step?',
        options: ['Cache at the edge and add cache capacity', 'Shard the links database by code, so each shard handles a slice of the redirect traffic', 'Rewrite the service in a faster language'], answer: 0 },
      { text: 'Cheap steps first: a power-law workload means a small hot set; cache those at the edge (with a short TTL) and grow the cache tier, so the database still sees only misses. Sharding comes when writes or the working set outgrow one primary, not before. **Follow-up 2, failure.** "The cache cluster restarts at peak."',
        question: 'What hurts on recovery?',
        options: ['Every request misses and the database is stampeded', 'Nothing, because the database is the source of truth', 'Clicks are lost'], answer: 0 },
      { text: 'A cold cache sends the full redirect rate to the database at once. Warm the hot set from the last hour\'s top codes before taking traffic, coalesce concurrent misses for the same code into one query, and let the edge serve slightly stale entries while it refills. **Follow-up 3, operability.** "How do you know redirects are healthy?"',
        question: 'Which signal pages someone?',
        options: ['Redirect p99 and 5xx rate at the edge', 'Database CPU, with an alert at 80% for five minutes on the primary and each replica', 'The number of links created'], answer: 0 },
      { text: 'The user journey is "click, land on the target fast", so the SLIs are edge-measured redirect latency and error rate, plus the cache hit rate as a leading indicator. Database CPU is a cause, not a symptom.' },
    ],
    hints: ['Cheap steps before sharding, plan the cold start, and measure what the user feels.'],
    explanation: 'Scale answers exhaust the cheap steps first; failure answers plan the recovery (a cold cache is its own outage); operability answers alert on user-facing symptoms. The [mock interview](/mock) injects follow-ups like these mid-answer.',
    skills: ['system-design', 'senior-signals'],
  })),
  writtenEx({
    slug: 'written-shortener-mock',
    title: 'Mock: the full shortener answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Design a URL shortener for our marketing team and our customers: create short links, redirect fast, and show click counts. You have 45 minutes."**\n\nWrite the answer you would give, in 10 to 14 sentences: requirements (including the ones I did not say), numbers, code generation, the redirect path, click counting, expiry, and what you would deep-dive next. Assume 10M new links and 1B redirects a month.',
    starter: 'Requirements (stated and hidden):\n\nNumbers:\n\nCodes:\n\nRedirect path:\n\nClicks:\n\nExpiry and takedowns:\n\nNext deep dive:\n',
    solution:
      'Requirements: create, redirect and count, plus the unstated rules: about 100 redirects per link created and fast everywhere, codes never repeat and private ones are unguessable, links expire or get disabled, and counting never slows a redirect.\n' +
      'Numbers: 1B redirects a month is about 385 a second, around 1,900 at peak; 10M links a month for 5 years is 600M codes, so 6 base62 characters give 57 billion and plenty of room, and 600M rows of about 500 bytes is about 300 GB.\n' +
      'Codes: each server leases a block of counter values (say 1,000 at a time) and encodes them in base62, so there is no central call per link and no collision check; private links use random codes with a uniqueness check instead.\n' +
      'Redirect path: the edge, then the redirect service reads a link cache and falls back to the database on a miss, answering 302 for editable links and 410 for expired ones.\n' +
      'Clicks: each redirect emits a click event asynchronously, and an aggregator writes daily rollups, so the redirect never touches a counter.\n' +
      'Expiry and takedowns: any change to a link invalidates its cache entry and purges the edge, so a disabled link stops working within seconds.\n' +
      'Next deep dive: a cold cache after a restart (warming and coalescing misses) and abuse detection for phishing links.',
    rubric: rubric([
      ['mid-hidden-requirements', 'Mid bar: Surfaces the unstated rules: read-heavy and fast, unique and unguessable codes, expiry and takedowns, counting off the path.'],
      ['mid-codes', 'Mid bar: Generates codes without collisions (counter blocks or random with a check) and sizes the code length.'],
      ['mid-cache', 'Mid bar: Serves redirects from a cache with a database fallback.'],
      ['mid-clicks-async', 'Mid bar: Counts clicks asynchronously, never on the redirect path.'],
      ['senior-numbers', 'Senior bar: Turns the monthly figures into a peak rate and a code-space size, and says what each decides.'],
      ['senior-invalidation', 'Senior bar: Invalidates cache and edge on edit, expiry and takedown, and answers 410 for expired links.'],
      ['senior-status', 'Senior bar: Chooses 302 over 301 for editable, counted links, with the reason.'],
    ]),
    hints: ['A tiny hot path, a code generator without a bottleneck, and everything else off the path.'],
    explanation: 'The shortener rewards discipline: keep the redirect to one cache read and one event, and push everything else (counting, rollups, invalidation) around it. The senior moves are the numbers that size the code space and the cache, the invalidation story, and the 301/302 choice.' + BAR + SHORTENER_REVEAL,
    skills: ['system-design', 'caching'],
  }),
  writtenEx({
    slug: 'explain-shortener-blocks',
    title: 'Explain it back: leased id blocks',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why does each server lease a block of counter values instead of asking a central counter for every new link, and what happens to a block when a server crashes?',
    solution: 'A central call per link puts one counter on every create, which becomes the bottleneck and a single point of failure. Leasing 1,000 values at a time makes it one call per thousand links, and a crashed server just leaves the rest of its block unused: codes have gaps but never repeat.',
    rubric: rubric([
      ['why', 'Gives the why: one central call per link is a bottleneck and a single point of failure.'],
      ['blocks', 'Leases a block of values per server and hands them out locally.'],
      ['crash', 'Says a crash leaves a gap, never a duplicate.'],
    ]),
    hints: ['Count the coordination calls, then think about the half-used block.'],
    explanation: 'Gaps are harmless for short codes; duplicates would send someone to the wrong page. Sequential codes are guessable, so private links use random codes with a uniqueness check instead.',
    skills: ['system-design'],
  }),
]), ['retrieve-shortener-ratio', 'clarify-shortener']);

export default module_(M, 'Cases 10-12: a Tracker, Webhooks and a Shortener', [trackerLesson, webhooksLesson, shortenerLesson]);
