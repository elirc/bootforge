import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, fromSrc, casesFrom } from './_sec.mjs';

const M = 'authorization';

// ---------- Lesson 1: authorization models ----------

const PARSE_SRC = code`
  export function parseTuple(str) {
    const hash = str.indexOf('#');
    if (hash < 0) return null;
    const object = str.slice(0, hash);
    const rest = str.slice(hash + 1);
    const at = rest.indexOf('@');
    if (at < 0) return null;
    const relation = rest.slice(0, at);
    const user = rest.slice(at + 1);
    const typed = (s) => s.indexOf(':') > 0 && s.indexOf(':') < s.length - 1;
    if (!typed(object) || !/^[a-z_]+$/.test(relation) || !typed(user)) return null;
    return { object, relation, user };
  }
`;
const parseRef = fromSrc(PARSE_SRC, 'parseTuple');

const ABAC_SRC = code`
  export function abacCheck(policy, ctx) {
    const get = (path) => path.split('.').reduce((cur, k) => (cur == null ? undefined : cur[k]), ctx);
    const holds = (c) => {
      const v = get(c.attr);
      if (v === undefined) return false;
      if (c.op === 'eq') return v === c.value;
      if (c.op === 'neq') return v !== c.value;
      if (c.op === 'in') return c.value.includes(v);
      if (c.op === 'gte') return v >= c.value;
      if (c.op === 'lte') return v <= c.value;
      if (c.op === 'eqAttr') {
        const other = get(c.other);
        return other !== undefined && v === other;
      }
      return false;
    };
    const matching = policy.filter((r) => (r.action === '*' || r.action === ctx.action) && r.when.every(holds));
    const deny = matching.find((r) => r.effect === 'deny');
    if (deny) return { decision: 'deny', by: deny.id };
    const allow = matching.find((r) => r.effect === 'allow');
    if (allow) return { decision: 'allow', by: allow.id };
    return { decision: 'deny', by: null };
  }
`;
const abacRef = fromSrc(ABAC_SRC, 'abacCheck');

const POLICY = [
  { id: 'same-tenant-read', effect: 'allow', action: 'read', when: [{ attr: 'subject.tenantId', op: 'eqAttr', other: 'resource.tenantId' }] },
  { id: 'dept-write', effect: 'allow', action: 'write', when: [{ attr: 'subject.tenantId', op: 'eqAttr', other: 'resource.tenantId' }, { attr: 'subject.dept', op: 'eqAttr', other: 'resource.dept' }, { attr: 'subject.clearance', op: 'gte', value: 2 }] },
  { id: 'owner-delete', effect: 'allow', action: 'delete', when: [{ attr: 'subject.tenantId', op: 'eqAttr', other: 'resource.tenantId' }, { attr: 'subject.role', op: 'eq', value: 'owner' }] },
  { id: 'legal-hold', effect: 'deny', action: 'delete', when: [{ attr: 'resource.legalHold', op: 'eq', value: true }] },
  { id: 'risky-network', effect: 'deny', action: '*', when: [{ attr: 'env.ipRisk', op: 'in', value: ['high', 'blocked'] }] },
];
const ANA = { id: 'ana', tenantId: 't1', dept: 'finance', clearance: 3, role: 'owner' };
const BEN = { id: 'ben', tenantId: 't1', dept: 'sales', clearance: 1, role: 'member' };
const REPORT = { tenantId: 't1', dept: 'finance', legalHold: false };

const EXPAND_SRC = code`
  export function expand(tuples, object, relation) {
    const users = new Set();
    const seen = new Set();
    const stack = [object + '#' + relation];
    while (stack.length) {
      const key = stack.pop();
      if (seen.has(key)) continue;
      seen.add(key);
      const [obj, rel] = key.split('#');
      for (const t of tuples) {
        if (t.object !== obj || t.relation !== rel) continue;
        if (t.user.includes('#')) stack.push(t.user);
        else users.add(t.user);
      }
    }
    return [...users].sort();
  }
`;
const expandRef = fromSrc(EXPAND_SRC, 'expand');

const TUPLES = [
  { object: 'doc:plan', relation: 'viewer', user: 'user:cara' },
  { object: 'doc:plan', relation: 'viewer', user: 'group:eng#member' },
  { object: 'doc:plan', relation: 'editor', user: 'user:ana' },
  { object: 'group:eng', relation: 'member', user: 'user:ben' },
  { object: 'group:eng', relation: 'member', user: 'group:platform#member' },
  { object: 'group:platform', relation: 'member', user: 'user:dev' },
  { object: 'group:platform', relation: 'member', user: 'group:eng#member' },
  { object: 'doc:plan', relation: 'parent', user: 'folder:q3' },
  { object: 'folder:q3', relation: 'viewer', user: 'user:fay' },
  { object: 'folder:q3', relation: 'editor', user: 'group:finance#member' },
  { object: 'group:finance', relation: 'member', user: 'user:gil' },
  { object: 'folder:q3', relation: 'parent', user: 'folder:root' },
  { object: 'folder:root', relation: 'viewer', user: 'user:hal' },
];

const REWRITES = {
  doc: {
    owner: ['this'],
    editor: ['this', { computed: 'owner' }, { from: 'parent', computed: 'editor' }],
    viewer: ['this', { computed: 'editor' }, { from: 'parent', computed: 'viewer' }],
  },
  folder: {
    editor: ['this', { from: 'parent', computed: 'editor' }],
    viewer: ['this', { computed: 'editor' }, { from: 'parent', computed: 'viewer' }],
  },
};

const CHECK_SRC = code`
  export function check(tuples, rewrites, object, relation, user) {
    const visited = new Set();
    const visit = (obj, rel) => {
      const key = obj + '#' + rel;
      if (visited.has(key)) return false;
      visited.add(key);
      const type = obj.split(':')[0];
      const rule = rewrites[type]?.[rel] ?? ['this'];
      for (const part of rule) {
        if (part === 'this') {
          for (const t of tuples) {
            if (t.object !== obj || t.relation !== rel) continue;
            if (t.user === user) return true;
            if (t.user.includes('#')) {
              const [o, r] = t.user.split('#');
              if (visit(o, r)) return true;
            }
          }
        } else if (part.from) {
          for (const t of tuples) {
            if (t.object === obj && t.relation === part.from && visit(t.user, part.computed)) return true;
          }
        } else if (visit(obj, part.computed)) {
          return true;
        }
      }
      return false;
    };
    return visit(object, relation);
  }
`;
const checkRef = fromSrc(CHECK_SRC, 'check');

const models = lesson('authz-models', 'RBAC, ABAC, and relationship-based access', `
## Choosing an authorization model

Courses 20 (Web Security & Auth Fundamentals, roles and permissions) and 31 (System Design for CRUD Apps, the \`expand-roles\` drill and tenant scoping) already built role checks and role hierarchies. This lesson is about the **architecture question**: which model fits the product, and how a permission check is evaluated when sharing gets complicated.

- **RBAC** (roles): users get roles, roles get permissions. Simple and auditable. It breaks down as **role explosion**: when access depends on *which* project, region, or document, you end up minting roles like \`editor-project-17\`.
- **ABAC** (attributes): a policy evaluates attributes of the subject, resource, action, and environment ("same tenant, same department, clearance at least 2, not from a high-risk network"). Good for cross-cutting rules; harder to answer "who can see this?".
- **ReBAC** (relationships): permissions follow a graph of relationships stored as **tuples** like \`doc:plan#viewer@group:eng#member\`. Google's published Zanzibar paper popularized the shape. Sharing, groups, nested folders, and inheritance fall out naturally: "viewers of a document include its editors and the viewers of its parent folder".

A ReBAC check is a **graph search**: start at \`(doc:plan, viewer)\`, follow direct tuples, group memberships (usersets), and **rewrite rules** (computed relations and parent inheritance) until you find the user or run out of edges. Group graphs can contain cycles, so the search needs a **visited set**.

> **How this comes up in the interview**
> - "How do permissions work for shared documents?" Tuples plus inheritance rules, a check API, and where it is cached.
> - "Why not just roles?" Name role explosion and the "who can access this resource?" query.
> - "A customer wants 'nobody outside the EU office can edit finance docs'." That is an attribute rule layered on top (ABAC as a deny overlay).

### Worked example: expanding a userset

\`\`\`js
function expand(tuples, object, relation) {
  const users = new Set();
  const seen = new Set();                        // guards against group cycles
  const stack = [object + '#' + relation];       // start: doc:plan#viewer
  while (stack.length) {
    const key = stack.pop();
    if (seen.has(key)) continue;                 // already expanded this userset
    seen.add(key);
    const [obj, rel] = key.split('#');
    for (const t of tuples) {
      if (t.object !== obj || t.relation !== rel) continue;
      if (t.user.includes('#')) stack.push(t.user);   // a group: expand it later
      else users.add(t.user);                         // a concrete user
    }
  }
  return [...users].sort();
}
\`\`\`

Line by line: the stack holds usersets still to expand. Each popped userset is marked seen, then every tuple granting that relation is either a concrete user (collected) or another userset (pushed). If \`group:eng\` contains \`group:platform\` and vice versa, the \`seen\` check stops the loop on the second visit. The code drills here are simulations of a permission service over in-memory tuple lists; a real one adds storage, caching, and consistency, which the next lesson covers.

### Common mistakes

- Picking ReBAC because it sounds advanced when the product has three fixed roles.
- Forgetting the reverse query: "list everything Ana can see" is a different, harder problem than "can Ana see this?".
- Writing a recursive check with no visited set; one cyclic group nesting takes the service down.
- Letting ABAC conditions on missing attributes evaluate to true. Missing data must fail closed.
`, [
  quiz({
    slug: 'quiz-role-explosion',
    prompt: 'Your RBAC system now has 600 roles with names like `editor-project-17-eu`. What does this most strongly suggest?',
    options: [
      'Access depends on resources, so tuples or attributes fit better',
      'The company needs a second RBAC system for the EU',
      'Roles should be cached more aggressively at the gateway',
      'Every service should keep its own local copy of the role table to avoid lookups',
    ],
    answer: 0,
    hints: ['What are the role names encoding?'],
    explanation: 'Role names that embed a project or a region are relationships and attributes in disguise. Modeling them as tuples (user is editor of project 17) or attributes (region = eu) removes the explosion and makes "who can access project 17?" answerable.',
    skills: ['authorization'],
  }),
  flashcard({
    slug: 'card-tuple-anatomy',
    front: 'Read the relationship tuple `doc:plan#viewer@group:eng#member` out loud.',
    back: '"Members of group eng are viewers of document plan." Shape: `object#relation@subject`, where the subject is a user or a **userset** (another `object#relation`).',
    explanation: 'Usersets let one tuple grant access to a whole group, which is why checks become graph searches.',
  }),
  stepsEx({
    slug: 'worked-shared-docs',
    title: 'Permissions for shared documents',
    prompt: 'Interviewer: **"How do permissions work for shared documents?"** The product has workspaces, nested folders, documents, groups, and per-document sharing.',
    steps: [
      { text: 'Start from the requirements: access is inherited (folder viewers can view documents inside), shared with groups, and granted per document. A fixed role table cannot express "viewer of this folder".',
        question: 'Which model do you propose?', options: ['Relationship tuples with inheritance rules', 'One global role per user', 'A separate database table per shared document'], answer: 0 },
      { text: 'Store tuples such as `doc:plan#parent@folder:q3`, `folder:q3#viewer@group:finance#member`, and `doc:plan#editor@user:ana`. Rules: editors are viewers; viewers of a document include viewers of its parent folder.',
        question: 'How is "can Gil view doc:plan?" answered?', options: ['Search from doc:plan#viewer through editors, the parent folder, and group memberships until Gil is found', 'Look up Gil\'s role', 'Scan every document Gil has opened'], answer: 0 },
      { text: 'The check walks doc:plan viewer -> parent folder:q3 viewer -> folder editor -> group finance members -> Gil. A visited set guards against cyclic group nesting, and a depth limit caps pathological graphs.',
        question: 'What is the expensive query you must also plan for?', options: ['Listing all documents a user can see (search results, the home page)', 'Changing a user\'s display name, which every document shows to collaborators', 'Counting documents per folder'], answer: 0 },
      { text: 'Close the answer with placement: "Checks go through one permission service with a cache. For list pages I filter search results with batch checks, and I keep a precomputed per-user access index for the home page. Revocation latency is the next thing I\'d discuss." That last sentence hands the interviewer the natural follow-up.' },
    ],
    hints: ['Requirements, then the tuple shape, then how a check walks, then the list query.'],
    explanation: 'The answer shows the model choice follows from inheritance and sharing requirements, explains the check as a graph walk with a cycle guard, and raises the hard part (listing) before the interviewer does.',
    skills: ['authorization', 'system-design'],
  }),
  fnEx({
    slug: 'parse-tuple',
    title: 'Parse a relationship tuple',
    prompt: 'Export `parseTuple(str)` for strings shaped `object#relation@user`, such as `doc:plan#viewer@user:ana` or `doc:plan#viewer@group:eng#member`. Split at the **first** `#` (object), then at the **first** `@` after it (relation, then user). Return `{ object, relation, user }`, or `null` when: either separator is missing, `object` or `user` lacks a `type:id` colon with text on both sides, or `relation` is not lowercase letters and underscores.',
    fn: 'parseTuple',
    cases: casesFrom(parseRef, [['doc:plan#viewer@user:ana'], ['doc:plan#viewer@group:eng#member'], ['folder:q3#parent@folder:root'], ['doc:plan@user:ana'], ['doc#viewer@user:ana'], ['doc:plan#Viewer@user:ana'], ['doc:plan#viewer@ana'], ['doc:plan#can_edit@user:x']]),
    starter: S('parseTuple(str)'),
    solution: PARSE_SRC,
    hints: ['`indexOf` finds the first separator; `slice` splits around it.', 'The user part may itself contain `#` (a userset), so only split the object off at the first `#`.'],
    explanation: 'Splitting at the first separators keeps usersets intact: in `doc:plan#viewer@group:eng#member` the user is `group:eng#member`. Rejecting malformed tuples at write time keeps the permission graph clean, which matters because every check walks it.',
    skills: ['authorization', 'crud-validation'],
  }),
  fnEx({
    slug: 'abac-check',
    title: 'Evaluate an ABAC policy',
    prompt: 'Export `abacCheck(policy, ctx)`. `ctx` is `{ subject, resource, action, env }`. Each rule is `{ id, effect, action, when }` where `effect` is `\'allow\'` or `\'deny\'`, `action` is an action name or `\'*\'`, and `when` is a list of conditions that must all hold. A condition is `{ attr, op, value }` with `op` one of `eq`, `neq`, `in` (value is an array), `gte`, `lte`, or `{ attr, op: \'eqAttr\', other }` comparing two attributes. Attribute paths are dotted, like `\'subject.tenantId\'`.\n\n' +
      'A condition on a **missing** attribute (undefined) is false, for every op. Decide with **deny overrides**: if any matching rule denies, return `{ decision: \'deny\', by: <first matching deny id> }`; else if any matching rule allows, `{ decision: \'allow\', by: <first matching allow id> }`; else `{ decision: \'deny\', by: null }`.',
    fn: 'abacCheck',
    cases: casesFrom(abacRef, [
      [POLICY, { subject: ANA, resource: REPORT, action: 'write', env: { ipRisk: 'low' } }],
      [POLICY, { subject: BEN, resource: REPORT, action: 'write', env: { ipRisk: 'low' } }],
      [POLICY, { subject: BEN, resource: REPORT, action: 'read', env: { ipRisk: 'low' } }],
      [POLICY, { subject: ANA, resource: { ...REPORT, legalHold: true }, action: 'delete', env: { ipRisk: 'low' } }],
      [POLICY, { subject: ANA, resource: REPORT, action: 'read', env: { ipRisk: 'high' } }],
      [POLICY, { subject: { id: 'eve', dept: 'finance', clearance: 5 }, resource: { dept: 'finance' }, action: 'read', env: {} }],
    ]),
    starter: S('abacCheck(policy, ctx)'),
    solution: ABAC_SRC,
    hints: ['Write a small `get(path)` that walks the dotted path and returns undefined when a step is missing.', 'Collect matching rules first, then look for a deny before an allow.'],
    explanation: 'Deny-overrides with default deny is the safe combination: a legal hold or a high-risk network wins over any allow, and nothing is allowed by accident. The last case matters most: a subject and resource with **no** tenant attributes must not match `eqAttr` (undefined equals undefined), or every unscoped record becomes readable.',
    skills: ['authorization'],
  }),
  fnEx({
    slug: 'expand-userset',
    title: 'Who has this relation?',
    prompt: 'Export `expand(tuples, object, relation)`. Each tuple is `{ object, relation, user }`; `user` is either a concrete subject (`user:ana`) or a userset (`group:eng#member`, containing `#`). Return the sorted list of concrete subjects that have `relation` on `object` directly or through nested usersets. Use a **visited set** of usersets: groups can contain each other. No rewrite rules here: only stored tuples.',
    fn: 'expand',
    cases: casesFrom(expandRef, [[TUPLES, 'doc:plan', 'viewer'], [TUPLES, 'group:platform', 'member'], [TUPLES, 'folder:q3', 'editor'], [TUPLES, 'doc:plan', 'owner']]),
    starter: S('expand(tuples, object, relation)'),
    solution: EXPAND_SRC,
    hints: ['Keep a stack of usersets like `doc:plan#viewer` to expand.', 'Mark a userset as seen before expanding it.'],
    explanation: 'The eng and platform groups contain each other, so without the visited set the expansion never ends. Expanding is the "who can see this?" query an admin page or an access review needs; note it ignores inheritance rules, which the challenge adds.',
    skills: ['authorization', 'problem-solving'],
    reviewOf: ref(M, 'authz-models', 'rebac-check'),
  }),
  outputEx({
    slug: 'output-deny-overrides',
    title: 'Deny overrides',
    code: code`
      const rules = [
        { id: 'members-read', effect: 'allow', match: (c) => c.member },
        { id: 'hold-no-delete', effect: 'deny', match: (c) => c.action === 'delete' && c.hold },
        { id: 'owners-delete', effect: 'allow', match: (c) => c.owner },
      ];
      function decide(c) {
        const hits = rules.filter((r) => r.match(c));
        const deny = hits.find((r) => r.effect === 'deny');
        if (deny) return 'deny (' + deny.id + ')';
        const allow = hits.find((r) => r.effect === 'allow');
        return allow ? 'allow (' + allow.id + ')' : 'deny (default)';
      }
      console.log(decide({ action: 'read', member: true }));
      console.log(decide({ action: 'delete', owner: true, member: true, hold: true }));
      console.log(decide({ action: 'delete', owner: true, member: true }));
      console.log(decide({ action: 'read' }));`,
    hints: ['Any matching deny wins; with no match at all, the default is deny.'],
    explanation: 'The second call matches two allows and one deny, and the deny wins. The third has no hold, so the first matching allow (members-read) is reported. The last matches nothing and falls to the default deny.',
  }),
  parsonsEx({
    slug: 'parsons-attr-path',
    title: 'Read a dotted attribute',
    prompt: 'Arrange the lines into `attr(ctx, path)`, which reads `\'subject.tenantId\'` from a context and returns undefined if any step is missing.',
    lines: [
      'function attr(ctx, path) {',
      '  let cur = ctx;',
      "  for (const key of path.split('.')) {",
      '    if (cur == null) return undefined;',
      '    cur = cur[key];',
      '  }',
      '  return cur;',
      '}',
    ],
    distractors: ['    cur = ctx[key];'],
    hints: ['Each step reads from the value found by the previous step.'],
    explanation: 'The loop walks one key at a time from the current value and stops at a missing step. The distractor always reads from the top-level context, so `subject.tenantId` would look up `ctx.tenantId`, which does not exist.',
    skills: ['authorization'],
  }),
  spotEx({
    slug: 'spot-expand-cycle',
    title: 'Expansion never finishes',
    prompt: 'With `group:eng` and `group:platform` listed as members of each other, `expand(tuples, \'group:eng\', \'member\')` never returns. Click the buggy line.',
    code: code`
      function expand(tuples, object, relation) {
        const users = new Set();
        const seen = new Set();
        const stack = [object + '#' + relation];
        while (stack.length) {
          const key = stack.pop();
          if (seen.has(key)) continue;
          const [obj, rel] = key.split('#');
          seen.add(obj);
          for (const t of tuples) {
            if (t.object !== obj || t.relation !== rel) continue;
            if (t.user.includes('#')) stack.push(t.user);
            else users.add(t.user);
          }
        }
        return [...users].sort();
      }`,
    bugLines: [9],
    hints: ['Compare what is added to `seen` with what is checked.'],
    explanation: 'Line 9 records the object (`group:eng`) but line 7 checks the full userset key (`group:eng#member`), so the check never matches and the two groups push each other forever. It must be `seen.add(key)`.',
    skills: ['authorization', 'debugging'],
  }),
  fillEx({
    slug: 'fill-tuples',
    title: 'Write the tuples',
    prompt: 'Fill the blanks so the tuples say: members of group eng can view the plan, and the plan lives in folder q3.',
    template: "doc:plan#___@group:eng#___\ndoc:plan#___@folder:q3",
    blanks: [['viewer'], ['member'], ['parent']],
    hints: ['The subject of the first tuple is a userset.'],
    explanation: 'The first tuple grants `viewer` to the userset `group:eng#member`. The second records the parent relation that inheritance rules follow (viewers of the folder can view the document).',
    skills: ['authorization'],
  }),
  matchEx({
    slug: 'match-models',
    title: 'Model to requirement',
    prompt: 'Match each requirement with the authorization approach that fits it best.',
    pairs: [
      ['Three fixed roles: admin, member, billing', 'Role-based access control'],
      ['Folders inherit sharing to the documents inside', 'Relationship tuples with inheritance'],
      ['No edits to finance records from high-risk networks', 'Attribute-based deny rule'],
      ['A record must never be read across tenants', 'Tenant scoping in every query'],
      ['Anyone with the link can view', 'Unguessable capability token'],
    ],
    hints: ['Some requirements are about structure, others about context.'],
    explanation: 'Real systems mix models: roles for coarse product permissions, tuples for sharing, attribute rules for cross-cutting constraints, tenant scoping as a backstop, and capability links for anonymous access. Saying which part of the product uses which model is a strong answer.',
  }),
  writtenEx({
    slug: 'written-shared-docs-permissions',
    title: 'Mock answer: permissions for shared documents',
    difficulty: 2,
    prompt: 'Interviewer: **"Your collaborative docs product has workspaces, nested folders, groups, and per-document sharing. How do permissions work?"** Write your spoken answer (8 to 12 sentences). Cover the model, how a check is evaluated, and the "list what I can see" query.',
    starter: 'Model and why:\n\nHow a check works:\n\nListing what a user can see:\n\nWhere it runs and how it is cached:\n',
    solution:
      'Access here depends on relationships: membership in groups, folder inheritance, and per-document shares, so I would use relationship tuples instead of roles. Tuples look like "group finance members are editors of folder q3" and "document plan has parent folder q3", stored in a permissions table indexed by object and relation. Rewrite rules say that editors are also viewers and that a document\'s viewers include its parent folder\'s viewers. A check is a graph search from the document and relation through those rules and group memberships until it finds the user, with a visited set because groups can nest each other, and a depth limit. Workspace roles still exist for coarse things like who can manage billing, so RBAC stays for that part. The hard query is listing: search results and the home page need "documents Ana can see". For search I would filter candidate results with batch checks; for the home page I would maintain a per-user index of recently accessible documents, updated asynchronously when tuples change. Checks run in one permissions service that every API handler calls, with a short-lived decision cache. I would also add tenant scoping in the data layer as a backstop, so a bug in a rule can never cross workspaces. The follow-up I would expect is how fast a revoke takes effect, which depends on that cache.',
    rubric: [
      { id: 'mid-model-choice', label: 'Mid bar: chooses relationship tuples (or explains why roles alone fail) because access follows sharing and inheritance.' },
      { id: 'mid-check-walk', label: 'Mid bar: explains a check as a walk through inheritance and group membership.' },
      { id: 'mid-cycle-guard', label: 'Mid bar: mentions a visited set or depth limit for nested groups.' },
      { id: 'mid-list-query', label: 'Mid bar: addresses the "list what I can see" query separately from single checks.' },
      { id: 'senior-mixed-models', label: 'Senior bar: keeps roles for coarse permissions and adds tenant scoping as a backstop, instead of one model for everything.' },
      { id: 'senior-anticipates', label: 'Senior bar: raises the caching and revocation-latency trade-off before being asked.' },
    ],
    hints: ['Model, check, list query, placement.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Mixing models deliberately and anticipating the revocation question show you have operated such a system, not just read about it.',
    skills: ['authorization', 'system-design'],
  }),
  codeEx({
    slug: 'rebac-check',
    title: 'Challenge: a relationship-based check with rewrites',
    difficulty: 3,
    prompt:
      'Export `check(tuples, rewrites, object, relation, user)` returning `true` or `false`. Tuples are `{ object, relation, user }` as in `expand`. `rewrites[type][relation]` (type is the part of the object before `:`) is a list of rule parts; a relation with no entry defaults to `[\'this\']`. Parts:\n\n' +
      '- `\'this\'`: tuples stored for `(object, relation)`. A tuple whose `user` equals `user` grants access; a userset user `obj#rel` is checked recursively.\n' +
      '- `{ computed: rel2 }`: the user has `relation` if they have `rel2` on the **same** object (editors are viewers).\n' +
      '- `{ from: rel1, computed: rel2 }`: for every tuple `(object, rel1, X)`, the user has `relation` if they have `rel2` on `X` (viewers of the parent folder).\n\n' +
      'Keep a **visited set** of `object#relation` pairs; a pair seen before counts as not granting access. The tests include cyclic groups and a cyclic folder chain, and the search must terminate.',
    starter: S('check(tuples, rewrites, object, relation, user)'),
    solution: CHECK_SRC,
    tests: [
      t('direct, computed, and group access', `${has('check')}
        const tuples = ${JSON.stringify(TUPLES)};
        const rewrites = ${JSON.stringify(REWRITES)};
        assert.equal(mod.check(tuples, rewrites, 'doc:plan', 'viewer', 'user:cara'), true);
        assert.equal(mod.check(tuples, rewrites, 'doc:plan', 'viewer', 'user:ana'), true);
        assert.equal(mod.check(tuples, rewrites, 'doc:plan', 'viewer', 'user:dev'), true);
        assert.equal(mod.check(tuples, rewrites, 'doc:plan', 'editor', 'user:cara'), false);`),
      t('inheritance through parent folders', `${has('check')}
        const tuples = ${JSON.stringify(TUPLES)};
        const rewrites = ${JSON.stringify(REWRITES)};
        assert.equal(mod.check(tuples, rewrites, 'doc:plan', 'viewer', 'user:fay'), true);
        assert.equal(mod.check(tuples, rewrites, 'doc:plan', 'editor', 'user:gil'), true);
        assert.equal(mod.check(tuples, rewrites, 'doc:plan', 'viewer', 'user:hal'), true);
        assert.equal(mod.check(tuples, rewrites, 'doc:plan', 'editor', 'user:hal'), false);`),
      t('cycles terminate', `${has('check')}
        const rewrites = ${JSON.stringify(REWRITES)};
        const tuples = [
          { object: 'group:a', relation: 'member', user: 'group:b#member' },
          { object: 'group:b', relation: 'member', user: 'group:a#member' },
          { object: 'folder:x', relation: 'parent', user: 'folder:y' },
          { object: 'folder:y', relation: 'parent', user: 'folder:x' },
          { object: 'folder:y', relation: 'viewer', user: 'group:a#member' },
          { object: 'doc:d', relation: 'parent', user: 'folder:x' },
        ];
        assert.equal(mod.check(tuples, rewrites, 'doc:d', 'viewer', 'user:zed'), false);
        tuples.push({ object: 'group:b', relation: 'member', user: 'user:zed' });
        assert.equal(mod.check(tuples, rewrites, 'doc:d', 'viewer', 'user:zed'), true);`),
      t('relations without rewrites use stored tuples only', `${has('check')}
        const tuples = [{ object: 'project:p', relation: 'admin', user: 'user:kim' }];
        assert.equal(mod.check(tuples, {}, 'project:p', 'admin', 'user:kim'), true);
        assert.equal(mod.check(tuples, {}, 'project:p', 'viewer', 'user:kim'), false);`),
    ],
    hints: ['Write a recursive `visit(obj, rel)` that returns a boolean and closes over one visited set.', 'For `\'this\'`, split a userset with `split(\'#\')` and visit it.', 'For `{ from, computed }`, loop over tuples `(obj, from, X)` and visit `(X, computed)`.'],
    explanation: 'Hal can view the plan because the plan\'s parent is q3, whose parent is root, where Hal is a viewer: two levels of tuple-to-userset inheritance. Gil edits through a group that edits the folder. The cycle test shows why the visited set is part of the contract: cyclic groups and folder chains exist in real data, and a permission check that hangs takes down every page that calls it.',
    skills: ['authorization', 'problem-solving'],
  }),
]);

// ---------- Lesson 2: authorization placement ----------

const FILTER_SRC = code`
  export function filterAuthorized(fetchPage, check, { pageSize, maxScan, after = null }) {
    const items = [];
    let cursor = after;
    let scanned = 0;
    while (items.length < pageSize && scanned < maxScan) {
      const batch = fetchPage(cursor, pageSize);
      if (batch.length === 0) return { items, next: null, scanned };
      for (const item of batch) {
        cursor = item.id;
        scanned++;
        if (check(item)) items.push(item.id);
        if (items.length === pageSize || scanned === maxScan) break;
      }
    }
    return { items, next: cursor, scanned };
  }
`;

const CACHE_SRC = code`
  export function decisionCache(events, { ttl, versioned }) {
    const granted = new Set();
    const versions = new Map();
    const cache = new Map();
    const answers = [];
    let hits = 0;
    let stale = 0;
    for (const e of events) {
      const key = e.subject + '|' + e.resource;
      if (e.type === 'grant' || e.type === 'revoke') {
        if (e.type === 'grant') granted.add(key); else granted.delete(key);
        versions.set(e.resource, (versions.get(e.resource) ?? 0) + 1);
        continue;
      }
      const truth = granted.has(key);
      const version = versions.get(e.resource) ?? 0;
      const entry = cache.get(key);
      let answer;
      if (entry && e.t - entry.at < ttl && (!versioned || entry.version === version)) {
        hits++;
        answer = entry.allowed;
      } else {
        answer = truth;
        cache.set(key, { allowed: truth, at: e.t, version });
      }
      if (answer !== truth) stale++;
      answers.push(answer);
    }
    return { answers, hits, stale };
  }
`;
const cacheRef = fromSrc(CACHE_SRC, 'decisionCache');

const CACHE_EVENTS = [
  { t: 0, type: 'grant', subject: 'ana', resource: 'doc1' },
  { t: 1, type: 'check', subject: 'ana', resource: 'doc1' },
  { t: 2, type: 'check', subject: 'ana', resource: 'doc1' },
  { t: 4, type: 'check', subject: 'ana', resource: 'doc1' },
  { t: 5, type: 'revoke', subject: 'ana', resource: 'doc1' },
  { t: 6, type: 'check', subject: 'ana', resource: 'doc1' },
  { t: 9, type: 'check', subject: 'ana', resource: 'doc1' },
  { t: 12, type: 'check', subject: 'ana', resource: 'doc1' },
  { t: 13, type: 'grant', subject: 'ben', resource: 'doc2' },
  { t: 14, type: 'check', subject: 'ben', resource: 'doc2' },
];

const VERSION_SRC = code`
  export function checkAtVersion(log, replicaVersion, token, object, relation, user) {
    if (replicaVersion < token) return { allowed: null, at: null };
    const live = new Set();
    const entries = log.filter((e) => e.v <= replicaVersion).sort((a, b) => a.v - b.v);
    for (const e of entries) {
      const key = e.object + '#' + e.relation + '@' + e.user;
      if (e.op === 'add') live.add(key);
      else live.delete(key);
    }
    return { allowed: live.has(object + '#' + relation + '@' + user), at: replicaVersion };
  }
`;
const versionRef = fromSrc(VERSION_SRC, 'checkAtVersion');

const VLOG = [
  { v: 1, op: 'add', object: 'doc:plan', relation: 'viewer', user: 'user:bob' },
  { v: 2, op: 'add', object: 'doc:plan', relation: 'viewer', user: 'user:ana' },
  { v: 5, op: 'remove', object: 'doc:plan', relation: 'viewer', user: 'user:bob' },
  { v: 3, op: 'add', object: 'doc:plan', relation: 'editor', user: 'user:ana' },
  { v: 8, op: 'add', object: 'doc:plan', relation: 'viewer', user: 'user:bob' },
];

const WINDOW_SRC = code`
  export function revocationWindow(design, slaMs) {
    const windowOf = (l, push) => (push && l.pushLagMs != null ? Math.min(l.pushLagMs, l.ttlMs) : l.ttlMs);
    const extra = design.replicationLagMs ?? 0;
    const total = (pushSet) => design.layers.reduce((s, l) => s + windowOf(l, pushSet.has(l.name)), 0) + extra;
    const pushing = new Set(design.layers.filter((l) => l.push).map((l) => l.name));
    const worstCaseMs = total(pushing);
    let dominant = null;
    let best = -1;
    for (const l of design.layers) {
      const w = windowOf(l, pushing.has(l.name));
      if (w > best) { best = w; dominant = l.name; }
    }
    const candidates = design.layers
      .filter((l) => !pushing.has(l.name) && l.pushLagMs != null && Math.min(l.pushLagMs, l.ttlMs) < l.ttlMs)
      .map((l) => ({ name: l.name, gain: l.ttlMs - Math.min(l.pushLagMs, l.ttlMs) }))
      .sort((a, b) => b.gain - a.gain || (a.name < b.name ? -1 : 1));
    const switchToPush = [];
    let worstAfterMs = worstCaseMs;
    for (const c of candidates) {
      if (worstAfterMs <= slaMs) break;
      pushing.add(c.name);
      switchToPush.push(c.name);
      worstAfterMs = total(pushing);
    }
    return { worstCaseMs, dominant, meetsSla: worstCaseMs <= slaMs, switchToPush, worstAfterMs, meetsAfter: worstAfterMs <= slaMs };
  }
`;
const windowRef = fromSrc(WINDOW_SRC, 'revocationWindow');

const DESIGN_A = {
  replicationLagMs: 2000,
  layers: [
    { name: 'gateway-session-cache', ttlMs: 60000, push: false, pushLagMs: 1000 },
    { name: 'service-decision-cache', ttlMs: 300000, push: false, pushLagMs: 2000 },
    { name: 'policy-service-cache', ttlMs: 30000, push: true, pushLagMs: 500 },
  ],
};
const DESIGN_B = {
  layers: [
    { name: 'jwt-role-claims', ttlMs: 900000, push: false, pushLagMs: null },
    { name: 'service-decision-cache', ttlMs: 60000, push: false, pushLagMs: 1000 },
  ],
};

const placement = lesson('authz-placement', 'Where authorization runs', `
## Gateway, service, or policy service?

Knowing the model is half the answer. The other half is **where checks run** and **how stale they can be**.

- **Gateway / edge**: verifies the token, the caller's identity, and coarse scopes ("this API key may call the reports API"). It cannot decide resource-level questions because it does not know who owns document 123.
- **Service handler**: the place that loads the resource, so it can ask "may Ana edit *this* document?". The risk is a forgotten check in one handler: centralize the check in one function every handler calls, and keep tenant scoping in the data layer as a backstop (course 31's repository-layer scoping).
- **Central policy service**: one decision point shared by many services, consistent rules, and an audit trail of decisions. It adds a network hop, so services **cache decisions**, and caches make revocation slow.
- **Service-to-service identity**: internal calls carry a workload identity (for example mutual TLS or signed service tokens) so a service can be told "the billing worker may read invoices, nothing else". This is concept-level here; the mechanism is out of scope.

Two consistency problems come up in follow-ups. **Revocation latency**: every cache layer between the source of truth and the check adds its window. **The "new enemy" problem**: Bob is removed from a document at version 5, then the document is edited at version 6. A replica still at version 4 would show Bob the *new* content. The fix is a **consistency token**: the content write records the permission version it was written at, and checks for it must be evaluated at a snapshot at least that new.

Listing is the third: when a page shows "documents I can see", fetching a page and then filtering it returns short or empty pages. Over-fetch in a loop with a scan budget, and push filters into the query where possible.

> **How this comes up in the interview**
> - "Where is authorization enforced?" Coarse at the gateway, resource-level in the service through one shared check, with a data-layer backstop.
> - "How fast does revoking access take effect?" Add up the cache windows, then say which layer you would invalidate by push.
> - "Search results include documents I cannot open." Filter with batch checks and over-fetch, or maintain an access index.

### Worked example: the over-fetch loop

\`\`\`js
function filterAuthorized(fetchPage, check, { pageSize, maxScan, after = null }) {
  const items = [];
  let cursor = after;
  let scanned = 0;
  while (items.length < pageSize && scanned < maxScan) {
    const batch = fetchPage(cursor, pageSize);         // keyset page after the cursor
    if (batch.length === 0) return { items, next: null, scanned };
    for (const item of batch) {
      cursor = item.id;                                 // advance past EVERY item scanned
      scanned++;
      if (check(item)) items.push(item.id);             // keep only what the user may see
      if (items.length === pageSize || scanned === maxScan) break;
    }
  }
  return { items, next: cursor, scanned };
}
\`\`\`

Line by line: keep fetching keyset pages until the page is full or the scan budget runs out. The cursor advances past every scanned item, authorized or not, so the next request resumes in the right place. The scan budget bounds the work for a user who can see almost nothing; the client gets a partial page and a cursor. These drills are in-memory simulations of caches and replicas; real systems add networks and clocks.

### Common mistakes

- Doing resource-level authorization at the gateway, which cannot see the resource.
- Caching decisions with a long TTL and no invalidation, then promising "instant revocation".
- Putting roles in a long-lived JWT and forgetting that those claims cannot be revoked before expiry.
- Filtering a page after fetching it and returning three results when the user asked for twenty.
`, [
  quiz({
    slug: 'quiz-gateway-limits',
    prompt: 'Which check can an API gateway in front of many services reliably make on its own?',
    options: [
      'The caller has a valid token with the reports:read scope',
      'The caller may edit document 123 because it is shared with their group',
      'The invoice belongs to the caller\'s workspace',
      'The caller is not on the document\'s blocked-users list',
    ],
    answer: 0,
    hints: ['Which check needs the resource itself?'],
    explanation: 'The gateway sees the token and the route, so it can check identity and coarse scopes. Ownership, sharing, and per-resource lists need the resource, which lives behind the service that loads it.',
    skills: ['authorization'],
  }),
  flashcard({
    slug: 'card-new-enemy',
    front: 'What is the "new enemy" problem in permission systems?',
    back: 'A user is removed from a resource, then the resource gets new content. A replica that has not yet seen the removal shows the removed user the **new** content. Fix: stamp content with the permission version (a consistency token) and evaluate checks at a snapshot at least that new.',
    explanation: 'Stale caches usually leak old data; the new enemy problem leaks data the user never had access to.',
  }),
  stepsEx({
    slug: 'worked-revocation-latency',
    title: 'How fast does revoking access take effect?',
    prompt: 'Interviewer: **"An admin removes Ana from a workspace. How long until she is locked out?"** Your design: a gateway caches session lookups for 60 s, each service caches permission decisions for 5 minutes, and the policy service reads from a replica with about 2 s of lag.',
    steps: [
      { text: 'Trace the path a check takes: gateway session cache -> service decision cache -> policy service -> replica of the permissions store. Each layer can serve an answer that is older than the truth.',
        question: 'What is the worst case if each layer can refill from the stale layer below just before that layer refreshes?', options: ['The windows add up: about 2 s + 5 min + 60 s', 'Only the longest window counts: 5 minutes total', 'Zero: the replica is the source of truth'], answer: 0 },
      { text: 'Worst case is the sum, a bit over six minutes. That is the honest answer to "how long?", and for an enterprise customer removing a fired employee it is too long.',
        question: 'Which single change shrinks it the most?', options: ['Invalidate the 5-minute service decision cache by pushing revocation events', 'Shorten the replica lag from 2 s to 1 s, and leave the cache as it is today', 'Add another cache layer'], answer: 0 },
      { text: 'Push invalidation on the largest window: the permissions store publishes "membership changed for Ana" and services drop matching entries within a second or two. The gateway session cache gets the same event, or a shorter TTL.',
        question: 'What if roles were embedded in a 15-minute JWT instead?', options: ['Claims cannot be pushed out of a token, so only a shorter token lifetime or a server-side check helps', 'Push invalidation fixes it the same way', 'The JWT would be revoked instantly'], answer: 0 },
      { text: 'Summarize: "Today revocation takes up to about six minutes. With push invalidation on the decision cache and the session cache, it is a few seconds, bounded by replica lag. I keep roles out of long-lived tokens so there is nothing I cannot revoke." The next lesson\'s challenge computes exactly this.' },
    ],
    hints: ['List the layers, add their windows, then fix the biggest one.'],
    explanation: 'Revocation latency is a sum of cache windows, so the answer is a number, not "it is eventually consistent". Naming the dominant layer and the one that cannot be pushed (token claims) is what makes the answer actionable.',
    skills: ['authorization', 'caching'],
  }),
  codeEx({
    slug: 'filter-authorized',
    title: 'Authorized list pages',
    prompt:
      'Export `filterAuthorized(fetchPage, check, { pageSize, maxScan, after = null })`. `fetchPage(cursor, limit)` returns up to `limit` items `{ id }` with ids greater than `cursor` (all items when `cursor` is null), in ascending order; an empty array means the source is exhausted. `check(item)` returns whether the user may see it.\n\n' +
      'Fetch batches of `pageSize` starting after `after`, scan items in order, and collect the ids that pass `check`. Stop when you have `pageSize` ids or have scanned `maxScan` items. The cursor advances past **every scanned item**.\n\n' +
      'Return `{ items, next, scanned }`: the authorized ids, the id of the last scanned item as the resume cursor (or `null` if a fetch came back empty), and the number of items scanned. Never call `check` more than `maxScan` times.',
    starter: S('filterAuthorized(fetchPage, check, { pageSize, maxScan, after = null })'),
    solution: FILTER_SRC,
    tests: [
      t('fills a page across batches', `${has('filterAuthorized')}
        const ids = Array.from({ length: 20 }, (_, i) => i + 1);
        const fetchPage = (after, limit) => ids.filter((id) => after === null || id > after).slice(0, limit).map((id) => ({ id }));
        const allowed = new Set([2, 5, 6, 9, 15]);
        assert.deepStrictEqual(mod.filterAuthorized(fetchPage, (x) => allowed.has(x.id), { pageSize: 3, maxScan: 100 }), { items: [2, 5, 6], next: 6, scanned: 6 });`),
      t('resumes and reaches the end', `${has('filterAuthorized')}
        const ids = Array.from({ length: 20 }, (_, i) => i + 1);
        const fetchPage = (after, limit) => ids.filter((id) => after === null || id > after).slice(0, limit).map((id) => ({ id }));
        const allowed = new Set([2, 5, 6, 9, 15]);
        assert.deepStrictEqual(mod.filterAuthorized(fetchPage, (x) => allowed.has(x.id), { pageSize: 3, maxScan: 100, after: 6 }), { items: [9, 15], next: null, scanned: 14 });`),
      t('the scan budget returns a partial page', `${has('filterAuthorized')}
        const ids = Array.from({ length: 20 }, (_, i) => i + 1);
        const fetchPage = (after, limit) => ids.filter((id) => after === null || id > after).slice(0, limit).map((id) => ({ id }));
        let calls = 0;
        const r = mod.filterAuthorized(fetchPage, (x) => { calls++; return x.id === 2; }, { pageSize: 3, maxScan: 4 });
        assert.deepStrictEqual(r, { items: [2], next: 4, scanned: 4 });
        assert.equal(calls, 4);`),
    ],
    hints: ['Set `cursor = item.id` before deciding whether the item is authorized.', 'Check both stop conditions inside the inner loop, too.'],
    explanation: 'Filtering after fetch is unavoidable when permissions live outside the main query, so the loop must over-fetch to fill the page and bound its own work. A user who can see 5 of 20 documents still gets full pages, and a user who can see almost nothing gets a fast partial page and a cursor instead of a full table scan.',
    skills: ['authorization', 'pagination'],
  }),
  fnEx({
    slug: 'decision-cache',
    title: 'Stale decisions in a cache',
    prompt: 'Export `decisionCache(events, { ttl, versioned })`, simulating a permission-decision cache. Events are in time order: `{ t, type: \'grant\' | \'revoke\', subject, resource }` change the truth and bump that **resource\'s** version (starting at 0); `{ t, type: \'check\', subject, resource }` asks for a decision.\n\n' +
      'For a check, a cached entry for `subject|resource` is used (a **hit**) if `t - entry.at < ttl` and, when `versioned` is true, the entry\'s version equals the resource\'s current version. Otherwise answer from the truth and store `{ allowed, at: t, version }`. A check is **stale** when its answer differs from the truth at that moment.\n\n' +
      'Return `{ answers, hits, stale }` with one boolean answer per check.',
    fn: 'decisionCache',
    cases: casesFrom(cacheRef, [[CACHE_EVENTS, { ttl: 10, versioned: false }], [CACHE_EVENTS, { ttl: 10, versioned: true }], [CACHE_EVENTS, { ttl: 3, versioned: false }]]),
    starter: S('decisionCache(events, { ttl, versioned })'),
    solution: CACHE_SRC,
    hints: ['Keep three maps: the truth, versions per resource, and the cache.', 'Count a stale answer by comparing it with the truth after deciding.'],
    explanation: 'With a 10-tick TTL and no versions, Ana keeps access for two checks after the revoke. Version-stamped entries miss as soon as the resource\'s permissions change, so nothing is stale, at the cost of a cache miss after every change. A 3-tick TTL alone narrows the window but still leaks: the entry refreshed at t=4 is served stale at t=6.',
    skills: ['authorization', 'caching'],
    reviewOf: ref(M, 'authz-placement', 'revocation-window'),
  }),
  fnEx({
    slug: 'check-at-version',
    title: 'Checks with a consistency token',
    prompt: 'Export `checkAtVersion(log, replicaVersion, token, object, relation, user)`. `log` is a list of tuple changes `{ v, op: \'add\' | \'remove\', object, relation, user }` (not necessarily sorted). A replica has applied every change with `v <= replicaVersion`. `token` is the permission version the content being read was written at.\n\n' +
      'If `replicaVersion < token`, the replica is too old to answer safely: return `{ allowed: null, at: null }` (the caller retries elsewhere). Otherwise apply the replica\'s changes in `v` order and return `{ allowed, at: replicaVersion }`, where `allowed` says whether the exact tuple `(object, relation, user)` is present.',
    fn: 'checkAtVersion',
    cases: casesFrom(versionRef, [
      [VLOG, 4, 6, 'doc:plan', 'viewer', 'user:bob'],
      [VLOG, 7, 6, 'doc:plan', 'viewer', 'user:bob'],
      [VLOG, 4, 3, 'doc:plan', 'viewer', 'user:bob'],
      [VLOG, 9, 6, 'doc:plan', 'viewer', 'user:bob'],
      [VLOG, 3, 0, 'doc:plan', 'editor', 'user:ana'],
    ]),
    starter: S('checkAtVersion(log, replicaVersion, token, object, relation, user)'),
    solution: VERSION_SRC,
    hints: ['Refuse first, then filter, sort by `v`, and replay adds and removes into a set.', "When `replicaVersion < token`, return `{ allowed: null, at: null }`. Otherwise replay the changes with `v <= replicaVersion` in `v` order, using a key such as `object + '#' + relation + '@' + user`, and report `at: replicaVersion`."],
    explanation: 'Bob was removed at version 5 and the document was edited at version 6. A replica at version 4 would still say Bob may view, so it must refuse to answer for content stamped 6. A replica at 7 correctly says no, and one at 9 sees Bob re-added at 8. For content written at version 3, the version-4 replica is fresh enough.',
    skills: ['authorization', 'consistency'],
  }),
  outputEx({
    slug: 'output-ttl-cache',
    title: 'A revoked user, still allowed',
    code: code`
      const ttl = 10;
      let truth = true;
      let entry = null;
      function check(t) {
        if (entry && t - entry.at < ttl) return 'cached ' + entry.allowed;
        entry = { allowed: truth, at: t };
        return 'fresh ' + truth;
      }
      console.log('t=1', check(1));
      truth = false;
      console.log('t=4', check(4));
      console.log('t=10', check(10));
      console.log('t=11', check(11));`,
    hints: ['The entry stored at t=1 is valid while t - 1 < 10.'],
    explanation: 'Access was revoked right after t=1, but the cached `true` is served at t=4 and t=10 because both are within 10 ticks of t=1. Only at t=11 does the entry expire and the real answer appear. That window is the revocation latency the TTL buys you.',
  }),
  parsonsEx({
    slug: 'parsons-cached-check',
    title: 'A version-aware cached check',
    prompt: 'Arrange the lines into `cachedCheck(cache, key, now, ttl, version, truth)`: reuse a fresh entry only if it was stored at the current permission version; otherwise call `truth()` and cache the result.',
    lines: [
      'function cachedCheck(cache, key, now, ttl, version, truth) {',
      '  const entry = cache.get(key);',
      '  const fresh = entry && now - entry.at < ttl;',
      '  if (fresh && entry.version === version) return entry.allowed;',
      '  cache.set(key, { allowed: truth(), at: now, version });',
      '  return cache.get(key).allowed;',
      '}',
    ],
    distractors: ['  const fresh = entry && now - entry.at > ttl;'],
    hints: ['Read the entry, decide whether it is usable, and only then refresh it.'],
    explanation: 'The entry is read, its age checked, and its version compared before anything is overwritten. The distractor inverts the age test, so only expired entries would be reused.',
    skills: ['caching', 'authorization'],
  }),
  spotEx({
    slug: 'spot-cursor-on-allowed',
    title: 'The page loop hangs',
    prompt: 'When a whole batch contains no authorized items, `filterAuthorized` never returns, and pages that do return repeat items the user already scanned. Click the buggy line.',
    code: code`
      function filterAuthorized(fetchPage, check, pageSize) {
        const items = [];
        let cursor = null;
        while (items.length < pageSize) {
          const batch = fetchPage(cursor, pageSize);
          if (batch.length === 0) return { items, next: null };
          for (const item of batch) {
            if (!check(item)) continue;
            cursor = item.id;
            items.push(item.id);
            if (items.length === pageSize) break;
          }
        }
        return { items, next: cursor };
      }`,
    bugLines: [9],
    hints: ['When does the cursor move?'],
    explanation: 'Line 9 runs only for authorized items, because line 8 skips the rest. A batch with nothing authorized leaves the cursor where it was, so the same batch is fetched forever. The cursor must advance for every scanned item, before the authorization check.',
    skills: ['debugging', 'pagination'],
  }),
  matchEx({
    slug: 'match-placement',
    title: 'Placement to decision',
    prompt: 'Match each enforcement point with the decision it is suited to make.',
    pairs: [
      ['API gateway', 'Valid token with the right scope'],
      ['Service handler', 'May this user edit this document'],
      ['Central policy service', 'One rule set shared by many services'],
      ['Database row-level security', 'Backstop when a query forgets the tenant'],
      ['Search result filter', 'Hide hits the user cannot open'],
    ],
    hints: ['Each layer sees different information.'],
    explanation: 'Each layer decides what it can see: the gateway sees tokens, the service sees the resource, the policy service sees all rules, the database sees rows, and search sees candidate hits. Defense in depth means using more than one of them on purpose.',
  }),
  writtenEx({
    slug: 'written-where-enforced',
    title: 'Mock answer: where is authorization enforced?',
    difficulty: 2,
    reviewOf: ref(M, 'authz-placement', 'written-fired-employee'),
    prompt: 'Interviewer: **"You have a gateway, six backend services, and a shared Postgres cluster with one schema per service. Where is authorization enforced, and why there?"** Write your spoken answer (6 to 10 sentences).',
    starter: 'At the gateway:\n\nIn each service:\n\nShared policy or library:\n\nBackstops:\n\nTrade-offs:\n',
    solution:
      'I would split it by what each layer can see. The gateway authenticates every request, rejects expired or malformed tokens, and checks coarse scopes such as "this API key may call the reports API", because it sees the token and route but not the resources. Resource-level decisions happen in the service that owns the resource, since only it knows that invoice 88 belongs to workspace 9. To avoid six slightly different implementations, every service calls one shared check, either a library or a policy service, through a single function each handler must use, and we test it with cross-tenant cases. Service-to-service calls carry a workload identity, so the billing worker can be limited to reading invoices. As a backstop, each service queries with the tenant id from the authenticated context, and I would consider row-level security for the most sensitive tables, so a forgotten filter fails closed. The trade-off of a central policy service is an extra hop on every request, so services cache decisions briefly, which means revocation is not instant; I would size that cache window to what customers accept.',
    rubric: [
      { id: 'mid-gateway-coarse', label: 'Mid bar: limits the gateway to authentication and coarse scopes, explaining that it cannot see resources.' },
      { id: 'mid-service-resource', label: 'Mid bar: puts resource-level checks in the owning service.' },
      { id: 'mid-single-check', label: 'Mid bar: uses one shared check function or policy service instead of ad hoc checks per handler.' },
      { id: 'mid-backstop', label: 'Mid bar: adds a data-layer backstop (tenant scoping or row-level security).' },
      { id: 'senior-service-identity', label: 'Senior bar: mentions workload identity for service-to-service calls and least privilege between services.' },
      { id: 'senior-cache-tradeoff', label: 'Senior bar: names the latency versus revocation trade-off of a central policy service and how to size it.' },
    ],
    hints: ['Split by what each layer can see.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Placement is defense in depth with each layer doing what it can actually decide, and the senior part is naming the costs: hops, caches, and revocation latency.',
    skills: ['authorization', 'system-design'],
  }),
  writtenEx({
    slug: 'written-fired-employee',
    title: 'Senior follow-up: still had access for ten minutes',
    difficulty: 3,
    prompt: 'Interviewer: **"An enterprise customer reports that an employee they removed from their workspace could still open documents for about ten minutes afterward. Walk me through how that happens in a design like ours and what you would change."** Assume a gateway, services with permission-decision caches, a policy service on a read replica, and JWT access tokens. Write your spoken answer (8 to 12 sentences).',
    starter: 'How it happens (each layer):\n\nThe worst-case number:\n\nWhat I would change, in order:\n\nWhat I would tell the customer:\n\nHow I would verify the fix:\n',
    solution:
      'First I would reconstruct the timeline from the audit log, but the shape is predictable: every layer between the membership table and the check can serve an older answer. If the access token carries workspace membership or roles and lives fifteen minutes, it alone explains ten minutes, because nothing server-side is asked. On top of that, each service caches decisions for some minutes, and the policy service reads from a replica with a few seconds of lag, and in the worst case those windows add. So I would compute the current worst case per layer and compare it to what we promise, which for removal of a person should be seconds, not minutes. The changes in order: take membership and roles out of the token, so the token only proves identity and checks always consult the permission system; publish a membership-changed event that services and the gateway use to drop cached decisions and to revoke that user\'s sessions; and keep TTLs as a safety net in case an event is missed. For high-risk actions like exports, I would bypass the cache entirely or use a consistency token so the check runs at least at the version of the removal. For the customer, I would explain the window honestly, confirm from logs exactly what was accessed in it, and give a date for the fix. To verify, I would add an automated test that removes a user and asserts denial within the target time across every service, and a metric for revocation lag in production. The broader lesson is that "eventually consistent permissions" needs a number attached and an owner.',
    rubric: [
      { id: 'mid-token-claims', label: 'Mid bar: identifies long-lived token claims as a cause that cannot be revoked server-side.' },
      { id: 'mid-cache-layers', label: 'Mid bar: names decision caches and replica lag as additional stale layers.' },
      { id: 'mid-push-invalidation', label: 'Mid bar: proposes event-driven invalidation and session revocation on removal.' },
      { id: 'senior-worst-case-number', label: 'Senior bar: computes or states a worst-case window as a sum of layers and compares it to a stated target.' },
      { id: 'senior-high-risk-bypass', label: 'Senior bar: treats high-risk actions differently (bypass cache or consistency token).' },
      { id: 'senior-verify-and-communicate', label: 'Senior bar: includes customer communication from audit evidence and a regression test or production metric for revocation lag.' },
    ],
    hints: ['Walk the layers from the token inward.', 'What number would you promise, and how would you prove it in production?'],
    explanation: 'This follow-up tests whether you can turn "caches make it eventually consistent" into a diagnosis, a number, a prioritized fix, and a way to prove it stays fixed. Checking every Mid bar item is a solid mid-level answer; the Senior bar items are what make an enterprise customer trust the answer.',
    skills: ['authorization', 'senior-signals'],
  }),
  fnEx({
    slug: 'revocation-window',
    title: 'Challenge: worst-case revocation window',
    difficulty: 3,
    prompt:
      'Export `revocationWindow(design, slaMs)`. `design` is `{ layers, replicationLagMs? }`; each layer is `{ name, ttlMs, push, pushLagMs }`. A layer\'s stale window is `min(pushLagMs, ttlMs)` when it uses push invalidation (`push: true`) and `pushLagMs` is not null, otherwise `ttlMs`. `pushLagMs: null` means the layer **cannot** be invalidated by push (for example, claims inside a token).\n\n' +
      '1. `worstCaseMs` = sum of all layer windows plus `replicationLagMs` (default 0). Windows add because each layer can refill from a stale layer below just before that layer refreshes.\n' +
      '2. `dominant` = the layer with the largest window (first in input order on ties).\n' +
      '3. If `worstCaseMs > slaMs`, plan fixes: candidates are layers not using push, with a non-null `pushLagMs`, whose push window is smaller than `ttlMs`. Sort by gain (`ttlMs - min(pushLagMs, ttlMs)`) descending, then name ascending, and switch them to push one at a time, recomputing, until the total is within `slaMs` or candidates run out.\n\n' +
      'Return `{ worstCaseMs, dominant, meetsSla, switchToPush, worstAfterMs, meetsAfter }`. With no fixes needed, `switchToPush` is `[]` and `worstAfterMs` equals `worstCaseMs`.',
    fn: 'revocationWindow',
    cases: casesFrom(windowRef, [[DESIGN_A, 10000], [DESIGN_A, 70000], [DESIGN_A, 400000], [DESIGN_B, 5000]]),
    starter: S('revocationWindow(design, slaMs)'),
    solution: WINDOW_SRC,
    hints: ['Write `windowOf(layer, usesPush)` and `total(setOfPushLayers)` helpers.', 'Track which layers push in a Set, so switching one is `set.add(name)`.', 'Stop switching as soon as the recomputed total is within the SLA.'],
    explanation: 'Design A starts at 362.5 seconds, dominated by the 5-minute service cache. Pushing that cache brings it to 64.5 seconds; pushing the gateway cache too brings it to 5.5 seconds, under a 10-second target. Design B can never meet a 5-second target: even with the service cache pushed it stays at 901 seconds, because the 15-minute token claims cannot be pushed; the answer there is to shorten the token or stop putting permissions in it, which `meetsAfter: false` forces you to say.',
    skills: ['authorization', 'caching'],
  }),
]);

export default module_(M, 'Authorization Architecture', [models, placement]);
