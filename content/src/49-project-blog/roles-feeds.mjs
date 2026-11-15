import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, BLOG, TRANSITIONS, ESCAPE_XML } from './_blog.mjs';

const M = 'roles-feeds';

const CAN_EDIT = `export function canEditPost(user, post) {
  if (!user) return false;
  if (user.role === 'editor' || user.role === 'admin') return true;
  return user.role === 'author' && post.authorId === user.id && post.status === 'draft';
}`;

const ABSOLUTE_URL = `export function absoluteUrl(base, path) {
  return base.replace(/\\/+$/, '') + '/' + path.replace(/^\\/+/, '');
}`;

const RSS_ITEM = `export function rssItem(post, baseUrl) {
  const link = escapeXml(absoluteUrl(baseUrl, '/posts/' + post.slug));
  return '<item><title>' + escapeXml(post.title) + '</title>' +
    '<link>' + link + '</link><guid isPermaLink="true">' + link + '</guid>' +
    '<pubDate>' + new Date(post.publishedAt).toUTCString() + '</pubDate>' +
    '<description>' + escapeXml(post.summary) + '</description></item>';
}`;

const SITEMAP_HEAD = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';

const BUILD_SITEMAP = `export function buildSitemap(baseUrl, posts, tags) {
  const loc = (path) => '<loc>' + escapeXml(absoluteUrl(baseUrl, path)) + '</loc>';
  const urls = ['<url>' + loc('/') + '</url>'];
  const live = posts.filter((p) => p.status === 'published').sort((a, b) => b.publishedAt - a.publishedAt);
  for (const p of live) urls.push('<url>' + loc('/posts/' + p.slug) + '<lastmod>' + new Date(p.updatedAt).toISOString().slice(0, 10) + '</lastmod></url>');
  for (const tag of [...tags].sort()) urls.push('<url>' + loc('/tags/' + tag) + '</url>');
  return '${SITEMAP_HEAD}' + urls.join('') + '</urlset>';
}`;

// ---------- Lesson 1: roles ----------

const roles = lesson('roles', 'Authors, Editors & Admins', `
## Who may do what

The CMS has three roles:

| role | can |
|---|---|
| **author** | create posts, edit **their own drafts**, submit their own drafts for review, comment |
| **editor** | everything an author can, plus edit any post, run every workflow action (publish, schedule, reject, archive...), moderate comments |
| **admin** | everything an editor can, plus delete any post and manage users' roles |

Two different questions hide in that table. **Role permissions** ask "may an editor publish at all?" **Ownership** asks "is this author editing *their own* post?" Many access-control bugs come from checking one and forgetting the other.

### Worked example: may this user edit this post?

\`\`\`js
function canEditPost(user, post) {
  if (!user) return false;                                      // anonymous
  if (user.role === 'editor' || user.role === 'admin') return true;
  return user.role === 'author' && post.authorId === user.id && post.status === 'draft';
}
\`\`\`

Walk three cases. Anonymous visitors stop at line 2. Editors and admins pass line 3 for any post. An author reaches line 4, which requires **all three** conditions: they are an author, they wrote the post, and it is still a draft. Once Ada submits her draft for review, she can no longer change it underneath the editor reading it.

### Enforce on the server

Hiding the "Publish" button for authors is good UX, but it is not security: anyone can send the request by hand. Every handler re-checks permissions with the user it authenticated, against the post it loaded from the database, and only then writes.

### Common mistakes

- Using \`||\` where the rule needs \`&&\`, so "own post **or** any draft" slips through.
- Trusting a \`role\` or \`authorId\` sent in the request body instead of loading them.
- Letting an admin demote themselves, leaving nobody able to manage users.
- Returning 404 versus 403 inconsistently, which leaks whether a draft exists.
`, [
  quiz({
    slug: 'quiz-server-checks',
    prompt: 'The editor UI hides the Publish button from authors. Why must the publish handler still check the user\'s role?',
    options: [
      'Anyone can send the HTTP request directly, so hiding a button prevents nothing',
      'Because the button might render slowly',
      'Because browsers cache old buttons',
      'It does not need to; hiding the button is enough, since users cannot click what they cannot see',
    ],
    answer: 0,
    hints: ['What can a user do with the browser dev tools or curl?'],
    explanation: 'The UI is a convenience for honest users. The server is the only place you control, so it must enforce every rule on every request.',
    skills: ['authorization'],
  }),
  flashcard({
    slug: 'card-role-vs-ownership',
    front: 'What is the difference between a role check and an ownership check?',
    back: 'A role check asks whether this kind of user may do the action at all (editors may publish). An ownership check asks whether this user is acting on their own resource (Ada may edit Ada\'s draft). Authors need both.',
    explanation: 'Checking only the role lets any author edit every author\'s posts; checking only ownership ignores what the role allows.',
  }),
  fnEx({
    slug: 'has-permission',
    title: 'Permission matrix',
    prompt: 'Export `hasPermission(role, perm)`. Authors have `post:create`, `post:edit-own`, `post:submit-own`, `comment:create`. Editors have all of those plus `post:edit-any`, `post:publish`, `comment:moderate`. Admins have all editor permissions plus `post:delete-any` and `user:manage`. Unknown roles (including inherited names like `constructor`) have nothing.',
    fn: 'hasPermission',
    starter: S('hasPermission(role, perm)'),
    solution: `const AUTHOR = ['post:create', 'post:edit-own', 'post:submit-own', 'comment:create'];
const EDITOR = [...AUTHOR, 'post:edit-any', 'post:publish', 'comment:moderate'];
const PERMS = { author: AUTHOR, editor: EDITOR, admin: [...EDITOR, 'post:delete-any', 'user:manage'] };

export function hasPermission(role, perm) {
  return Object.hasOwn(PERMS, role) && PERMS[role].includes(perm);
}`,
    cases: [
      { args: ['author', 'post:create'], expect: true },
      { args: ['author', 'post:publish'], expect: false },
      { args: ['editor', 'post:edit-own'], expect: true },
      { args: ['editor', 'comment:moderate'], expect: true },
      { args: ['editor', 'user:manage'], expect: false },
      { args: ['admin', 'user:manage'], expect: true },
      { args: ['admin', 'post:publish'], expect: true },
      { args: ['guest', 'comment:create'], expect: false },
      { args: ['constructor', 'post:create'], expect: false },
    ],
    hints: ['Build each role\'s list by spreading the one below it.', "`const AUTHOR = [...]; const EDITOR = [...AUTHOR, ...]; const ADMIN = [...EDITOR, ...]`, then look up the role's list and use `includes`."],
    explanation: 'Spreading the lower role\'s list makes the hierarchy explicit and keeps it consistent: adding an author permission automatically grants it to editors and admins.',
    skills: ['authorization'],
  }),
  stepsEx({
    slug: 'worked-can-edit',
    title: 'Edit checks',
    prompt: 'Use `canEditPost(user, post)` from the lesson on a few cases. The post is `{ authorId: 1, status: "draft" }` unless stated otherwise.',
    steps: [
      { text: 'Case 1: `user = { id: 3, role: "editor" }`. Line 3 checks for editor or admin first.',
        question: 'Result?', options: ['`true`', '`false`', 'It depends on the status'], answer: 0 },
      { text: 'Editors may edit any post, so `true`. Case 2: `user = { id: 2, role: "author" }` (Ben) on Ada\'s draft.',
        question: 'Result?', options: ['`false`, because `post.authorId !== user.id`', '`true`, because it is a draft', '`true`, because Ben is an author and authors may edit'], answer: 0 },
      { text: 'Ben is not the owner, so `false` even though it is a draft. Case 3: Ada (`{ id: 1, role: "author" }`) after she submitted the post, so `status: "in_review"`.',
        question: 'Result?', options: ['`false`', '`true`', 'It throws'], answer: 0 },
      { text: 'Authors may only edit drafts, so `false`. If an editor rejects the post it goes back to `draft`, and Ada can edit again. Every condition on line 4 is joined with `&&`: all must hold.' },
    ],
    hints: ['Check the role branch first, then the three author conditions.'],
    explanation: 'Walking concrete cases is the fastest way to find a missing condition. The status condition is what stops authors from changing posts while editors are reviewing them.',
  }),
  fnEx({
    slug: 'can-edit-post',
    title: 'May this user edit?',
    prompt: 'Export `canEditPost(user, post)`. `user` is `{ id, role }` or `null`; `post` is `{ authorId, status }`. Editors and admins may edit any post. Authors may edit only their own posts while the status is `draft`. Everyone else may not.',
    fn: 'canEditPost',
    starter: S('canEditPost(user, post)'),
    solution: CAN_EDIT,
    cases: [
      { args: [{ id: 1, role: 'author' }, { authorId: 1, status: 'draft' }], expect: true },
      { args: [{ id: 2, role: 'author' }, { authorId: 1, status: 'draft' }], expect: false },
      { args: [{ id: 1, role: 'author' }, { authorId: 1, status: 'in_review' }], expect: false },
      { args: [{ id: 3, role: 'editor' }, { authorId: 1, status: 'published' }], expect: true },
      { args: [{ id: 4, role: 'admin' }, { authorId: 1, status: 'archived' }], expect: true },
      { args: [null, { authorId: 1, status: 'draft' }], expect: false },
      { args: [{ id: 1, role: 'guest' }, { authorId: 1, status: 'draft' }], expect: false },
    ],
    hints: ['Handle `null` first, then the broad roles, then the author rule.', "`if (!user) return false`; editors and admins return true; an author needs `post.authorId === user.id && post.status === 'draft'`."],
    explanation: 'The author rule combines ownership and workflow state. Checking the role explicitly on the last line means an unknown role, like a mistyped `guest`, falls through to `false`.',
    skills: ['authorization'],
  }),
  fnEx({
    slug: 'can-apply-action',
    title: 'May this user run an action?',
    prompt: 'Export `canApplyAction(user, post, action)`. Workflow actions are `submit`, `reject`, `schedule`, `unschedule`, `publish`, `unpublish`, `archive`, `restore`. Editors and admins may run any of them. Authors may only `submit`, and only on their own post. Anonymous users and unknown actions → `false`. (Whether the move is legal from the current status is the state machine\'s job, not this function\'s.)',
    fn: 'canApplyAction',
    starter: S('canApplyAction(user, post, action)'),
    solution: `const ACTIONS = ['submit', 'reject', 'schedule', 'unschedule', 'publish', 'unpublish', 'archive', 'restore'];

export function canApplyAction(user, post, action) {
  if (!user || !ACTIONS.includes(action)) return false;
  if (user.role === 'editor' || user.role === 'admin') return true;
  return user.role === 'author' && action === 'submit' && post.authorId === user.id;
}`,
    cases: [
      { args: [{ id: 1, role: 'author' }, { authorId: 1 }, 'submit'], expect: true },
      { args: [{ id: 1, role: 'author' }, { authorId: 1 }, 'publish'], expect: false },
      { args: [{ id: 2, role: 'author' }, { authorId: 1 }, 'submit'], expect: false },
      { args: [{ id: 3, role: 'editor' }, { authorId: 1 }, 'archive'], expect: true },
      { args: [{ id: 4, role: 'admin' }, { authorId: 1 }, 'delete'], expect: false },
      { args: [null, { authorId: 1 }, 'submit'], expect: false },
    ],
    hints: ['Reject unknown actions before looking at the role.', "After the unknown-action check, return false for `null`, true for editors and admins, and for authors only `action === 'submit' && post.authorId === user.id`."],
    explanation: 'Permission and legality are separate questions with separate functions: this one answers "may this person try?", and `nextStatus` answers "is the move allowed from here?". The handler needs both to say yes.',
    skills: ['authorization'],
  }),
  spotEx({
    slug: 'spot-or-ownership',
    title: 'Editing other people\'s drafts',
    prompt: 'Ben (an author) can edit Ada\'s draft, and Ada can still edit her own post after it is published. Click the faulty line.',
    code: code`
      function canEditPost(user, post) {
        if (!user) return false;
        if (user.role === 'editor' || user.role === 'admin') return true;
        return post.authorId === user.id || post.status === 'draft';
      }`,
    bugLines: [4],
    hints: ['Should the author rule need one condition or both?'],
    explanation: 'Line 4 joins ownership and draft status with `||`, so either one is enough: any draft is editable by anyone, and an owner can edit in any status. Both must hold, so it should use `&&` (and check the author role).',
    skills: ['debugging', 'authorization'],
  }),
  parsonsEx({
    slug: 'parsons-edit-handler',
    title: 'Guard an edit handler',
    prompt: 'Arrange the handler so a missing post is a 404, a disallowed edit is a 403, and only then is anything saved. `req.user` is already authenticated.',
    lines: [
      'function updatePostHandler(req, db) {',
      '  const post = findPost(db, req.params.id);',
      "  if (!post) return { status: 404, body: { error: 'not_found' } };",
      "  if (!canEditPost(req.user, post)) return { status: 403, body: { error: 'forbidden' } };",
      '  const saved = savePost(db, post.id, req.body);',
      '  return { status: 200, body: saved };',
      '}',
    ],
    distractors: ["  if (post.authorId !== req.user.id) return { status: 403, body: { error: 'forbidden' } };"],
    hints: ['You cannot check permissions on a post you have not loaded.'],
    explanation: 'Load, check existence, check permission, then write. The distractor is an ownership-only check, which would lock editors out of every post they did not write.',
    skills: ['authorization', 'http-semantics'],
  }),
  fillEx({
    slug: 'fill-visible-posts',
    title: 'What an author can see',
    prompt: 'Complete the query for an author\'s post list: every published post plus all of their own posts in any status.',
    template: "db.prepare(\"SELECT id, title, status FROM posts WHERE status = 'published' ___ author_id = ___ ORDER BY id\").all(user.id);",
    blanks: [['OR', 'or'], ['?']],
    hints: ['A post qualifies if either condition holds.'],
    explanation: '`OR` unions the two sets: public posts and the author\'s own drafts. The user id is bound with `?`, and it comes from the authenticated session, never from the request.',
  }),
  codeEx({
    slug: 'visible-posts',
    title: 'Posts a user may see',
    prompt: 'Export `visiblePosts(db, user)`. `user` is `{ id, role }` or `null`. Anonymous users see published posts. Authors see published posts plus their own posts in any status. Editors and admins see every post. Return `[{ id, title, status }]` ordered by id.',
    starter: S('visiblePosts(db, user)'),
    solution: `export function visiblePosts(db, user) {
  const cols = 'SELECT id, title, status FROM posts ';
  let rows;
  if (user && (user.role === 'editor' || user.role === 'admin')) rows = db.prepare(cols + 'ORDER BY id').all();
  else if (user && user.role === 'author') rows = db.prepare(cols + "WHERE status = 'published' OR author_id = ? ORDER BY id").all(user.id);
  else rows = db.prepare(cols + "WHERE status = 'published' ORDER BY id").all();
  return rows.map((r) => ({ id: r.id, title: r.title, status: r.status }));
}`,
    tests: [
      t('anonymous and author views', `${has('visiblePosts')} ${BLOG} addPost({ author: 1, title: 'Ada draft' }); addPost({ author: 2, title: 'Ben draft' }); addPost({ author: 2, title: 'Ben live', status: 'published', publishedAt: 1 }); assert.deepStrictEqual(plain(mod.visiblePosts(db, null)), [{ id: 3, title: 'Ben live', status: 'published' }]); assert.deepStrictEqual(mod.visiblePosts(db, { id: 1, role: 'author' }).map((p) => p.id), [1, 3]); assert.deepStrictEqual(mod.visiblePosts(db, { id: 2, role: 'author' }).map((p) => p.id), [2, 3]);`),
      t('editors see everything', `${has('visiblePosts')} ${BLOG} addPost({ author: 1 }); addPost({ author: 2, status: 'archived', publishedAt: 1 }); assert.deepStrictEqual(mod.visiblePosts(db, { id: 3, role: 'editor' }).map((p) => p.status), ['draft', 'archived']); assert.equal(mod.visiblePosts(db, { id: 4, role: 'admin' }).length, 2);`),
      t('unknown roles get the public view', `${has('visiblePosts')} ${BLOG} addPost({ author: 1 }); assert.deepStrictEqual(mod.visiblePosts(db, { id: 1, role: 'guest' }), []);`),
    ],
    hints: ['Pick one of three queries based on the role.', "Anonymous: `WHERE status = 'published'`; author: `WHERE status = 'published' OR author_id = ?`; editor and admin: no WHERE. Always `ORDER BY id`."],
    explanation: 'Filtering in SQL means drafts never leave the database for someone who may not see them. Defaulting unknown roles to the public view fails safe.',
    skills: ['authorization'],
  }),
  fnEx({
    slug: 'change-role',
    title: 'Change a user\'s role',
    prompt: 'Export `changeRole(actor, target, newRole)`. Only admins may change roles (`{ ok: false, error: \'forbidden\' }`). `newRole` must be `author`, `editor` or `admin` (`\'invalid_role\'`). Admins may not change their own role (`\'cannot_change_own_role\'`). Check in that order. Success → `{ ok: true, user }` with a new user object.',
    fn: 'changeRole',
    starter: S('changeRole(actor, target, newRole)'),
    solution: `export function changeRole(actor, target, newRole) {
  if (actor.role !== 'admin') return { ok: false, error: 'forbidden' };
  if (!['author', 'editor', 'admin'].includes(newRole)) return { ok: false, error: 'invalid_role' };
  if (actor.id === target.id) return { ok: false, error: 'cannot_change_own_role' };
  return { ok: true, user: { ...target, role: newRole } };
}`,
    cases: [
      { args: [{ id: 4, role: 'admin' }, { id: 2, name: 'Ben', role: 'author' }, 'editor'], expect: { ok: true, user: { id: 2, name: 'Ben', role: 'editor' } } },
      { args: [{ id: 3, role: 'editor' }, { id: 2, name: 'Ben', role: 'author' }, 'editor'], expect: { ok: false, error: 'forbidden' } },
      { args: [{ id: 4, role: 'admin' }, { id: 2, name: 'Ben', role: 'author' }, 'owner'], expect: { ok: false, error: 'invalid_role' } },
      { args: [{ id: 4, role: 'admin' }, { id: 4, name: 'Dev', role: 'admin' }, 'author'], expect: { ok: false, error: 'cannot_change_own_role' } },
    ],
    hints: ['Spread the target into a new object with the new role.', "Check in order: `actor.role !== 'admin'`, then the role list, then `actor.id === target.id`; on success return `{ ok: true, user: { ...target, role: newRole } }`."],
    explanation: 'Blocking self-changes prevents the last admin from locking everyone out, and validating the role against a fixed list stops typos from creating a role no check recognizes.',
    skills: ['authorization', 'immutability'],
  }),
  codeEx({
    slug: 'perform-action',
    title: 'Challenge: authorized workflow actions',
    difficulty: 3,
    prompt: `Export \`performAction(db, userId, postId, action, now)\` combining roles with the workflow table from the first module. Supported actions: \`submit\`, \`reject\`, \`unschedule\`, \`publish\`, \`unpublish\`, \`archive\`, \`restore\` (not \`schedule\`, which needs a time). Return the first error that applies, in this order:

1. user not found → \`'unauthenticated'\`
2. post not found → \`'not_found'\`
3. action not supported → \`'unknown_action'\`
4. not permitted (editors/admins: any action; authors: only \`submit\` on their own post) → \`'forbidden'\`
5. guarded \`UPDATE\` changes nothing → \`'invalid_transition'\`

The update sets \`status\`, \`updated_at = now\`, \`publish_at = NULL\`, and \`published_at = COALESCE(published_at, now)\` when publishing. Success → \`{ ok: true, status }\`; errors → \`{ ok: false, error }\`.`,
    starter: S('performAction(db, userId, postId, action, now)'),
    solution: `${TRANSITIONS}

export function performAction(db, userId, postId, action, now) {
  const user = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
  if (!user) return { ok: false, error: 'unauthenticated' };
  const post = db.prepare('SELECT id, author_id FROM posts WHERE id = ?').get(postId);
  if (!post) return { ok: false, error: 'not_found' };
  if (action === 'schedule' || !Object.hasOwn(TRANSITIONS, action)) return { ok: false, error: 'unknown_action' };
  const staff = user.role === 'editor' || user.role === 'admin';
  const ownSubmit = user.role === 'author' && action === 'submit' && post.author_id === user.id;
  if (!staff && !ownSubmit) return { ok: false, error: 'forbidden' };
  const t = TRANSITIONS[action];
  const marks = t.from.map(() => '?').join(', ');
  const r = db.prepare(
    'UPDATE posts SET status = ?, updated_at = ?, publish_at = NULL, ' +
    "published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, ?) ELSE published_at END " +
    'WHERE id = ? AND status IN (' + marks + ')'
  ).run(t.to, now, t.to, now, postId, ...t.from);
  if (r.changes === 0) return { ok: false, error: 'invalid_transition' };
  return { ok: true, status: t.to };
}`,
    tests: [
      t('author submits, editor publishes', `${has('performAction')} ${BLOG} const p = addPost({ author: 1 }); assert.deepStrictEqual(mod.performAction(db, 1, p, 'submit', 10), { ok: true, status: 'in_review' }); assert.deepStrictEqual(mod.performAction(db, 3, p, 'publish', 20), { ok: true, status: 'published' }); assert.deepStrictEqual([getPost(p).published_at, getPost(p).updated_at], [20, 20]);`),
      t('authors cannot publish or touch others', `${has('performAction')} ${BLOG} const p = addPost({ author: 1 }); assert.deepStrictEqual(mod.performAction(db, 1, p, 'publish', 1), { ok: false, error: 'forbidden' }); assert.deepStrictEqual(mod.performAction(db, 2, p, 'submit', 1), { ok: false, error: 'forbidden' }); assert.equal(getPost(p).status, 'draft');`),
      t('legality is still enforced for staff', `${has('performAction')} ${BLOG} const p = addPost({ author: 1 }); assert.deepStrictEqual(mod.performAction(db, 4, p, 'archive', 1), { ok: false, error: 'invalid_transition' }); const s = addPost({ status: 'scheduled', publishAt: 99 }); assert.deepStrictEqual(mod.performAction(db, 3, s, 'unschedule', 5), { ok: true, status: 'draft' }); assert.equal(getPost(s).publish_at, null);`),
      t('error order', `${has('performAction')} ${BLOG} const p = addPost({ author: 1 }); assert.deepStrictEqual(mod.performAction(db, 99, 404, 'nope', 1), { ok: false, error: 'unauthenticated' }); assert.deepStrictEqual(mod.performAction(db, 1, 404, 'nope', 1), { ok: false, error: 'not_found' }); assert.deepStrictEqual(mod.performAction(db, 1, p, 'schedule', 1), { ok: false, error: 'unknown_action' }); assert.deepStrictEqual(mod.performAction(db, 2, p, 'constructor', 1), { ok: false, error: 'unknown_action' });`),
      t('republishing keeps the first date', `${has('performAction')} ${BLOG} const p = addPost({ status: 'published', publishedAt: 7 }); mod.performAction(db, 4, p, 'unpublish', 8); mod.performAction(db, 4, p, 'publish', 9); assert.equal(getPost(p).published_at, 7);`),
    ],
    hints: ['Load the user and the post from the database; never trust ids or roles from elsewhere.', 'Check permission before the state machine, so authors learn "forbidden" rather than hints about status.', 'Reuse the guarded UPDATE from the workflow lesson.'],
    explanation: 'Each layer answers one question in a fixed order: who are you, does the thing exist, is the action real, may you do it, is it legal right now. The guarded UPDATE still makes the final legality check atomic, so a race between two editors cannot produce an illegal status.',
    skills: ['authorization', 'sql-transactions'],
  }),
  codeEx({
    slug: 'edit-post-as',
    title: 'Edit a post as a user',
    prompt: 'Export `editPostAs(db, userId, postId, patch, now)` (include `canEditPost`). `patch` may hold `title` and/or `bodyMd`. Errors in order: `\'unauthenticated\'` (unknown user), `\'not_found\'`, `\'forbidden\'` (by `canEditPost`, using the loaded user and post), `\'invalid_title\'` (a given title must be 1-200 characters after trimming). Then update the given fields and `updated_at = now`, and return `{ ok: true }`.',
    starter: S('editPostAs(db, userId, postId, patch, now)'),
    solution: `${CAN_EDIT}

export function editPostAs(db, userId, postId, patch, now) {
  const user = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
  if (!user) return { ok: false, error: 'unauthenticated' };
  const row = db.prepare('SELECT author_id, status, title, body_md FROM posts WHERE id = ?').get(postId);
  if (!row) return { ok: false, error: 'not_found' };
  if (!canEditPost({ id: user.id, role: user.role }, { authorId: row.author_id, status: row.status })) return { ok: false, error: 'forbidden' };
  let title = row.title;
  if (patch.title !== undefined) {
    title = typeof patch.title === 'string' ? patch.title.trim() : '';
    if (title.length < 1 || title.length > 200) return { ok: false, error: 'invalid_title' };
  }
  db.prepare('UPDATE posts SET title = ?, body_md = ?, updated_at = ? WHERE id = ?').run(title, patch.bodyMd ?? row.body_md, now, postId);
  return { ok: true };
}`,
    tests: [
      t('author edits own draft', `${has('editPostAs')} ${BLOG} const p = addPost({ author: 1, title: 'Old', body: 'b' }); assert.deepStrictEqual(mod.editPostAs(db, 1, p, { title: ' New ' }, 5), { ok: true }); assert.deepStrictEqual([getPost(p).title, getPost(p).body_md, getPost(p).updated_at], ['New', 'b', 5]);`),
      t('ownership and status are enforced', `${has('editPostAs')} ${BLOG} const p = addPost({ author: 1 }); const r = addPost({ author: 1, status: 'in_review' }); assert.deepStrictEqual(mod.editPostAs(db, 2, p, { bodyMd: 'x' }, 1), { ok: false, error: 'forbidden' }); assert.deepStrictEqual(mod.editPostAs(db, 1, r, { bodyMd: 'x' }, 1), { ok: false, error: 'forbidden' }); assert.deepStrictEqual(mod.editPostAs(db, 3, r, { bodyMd: 'edited' }, 1), { ok: true }); assert.equal(getPost(r).body_md, 'edited'); assert.equal(getPost(p).body_md, '');`),
      t('errors', `${has('editPostAs')} ${BLOG} const p = addPost({ author: 1 }); assert.deepStrictEqual(mod.editPostAs(db, 9, p, {}, 1), { ok: false, error: 'unauthenticated' }); assert.deepStrictEqual(mod.editPostAs(db, 1, 99, {}, 1), { ok: false, error: 'not_found' }); assert.deepStrictEqual(mod.editPostAs(db, 1, p, { title: '' }, 1), { ok: false, error: 'invalid_title' });`),
    ],
    hints: ['Map the database row to the `{ authorId, status }` shape `canEditPost` expects.', "Load the user, then the post, then call `canEditPost(user, { authorId: row.author_id, status: row.status })`; validate the patch only after the permission check."],
    explanation: 'The handler loads the real user and post and asks one shared policy function, so the rule lives in one place and every caller agrees with the UI. Validation runs only after authorization, so a forbidden user learns nothing about what a valid edit looks like.',
    reviewOf: ref(M, 'roles', 'perform-action'),
    skills: ['authorization', 'crud-validation'],
  }),
]);

// ---------- Lesson 2: feeds ----------

const feeds = lesson('feeds', 'RSS & Sitemaps', `
## Machine-readable outputs

People read the blog in a browser. Programs read it too: **feed readers** poll an RSS feed for new posts, and **search engines** read a sitemap to find every page. Both are XML documents that the CMS generates as strings.

An RSS item looks like this:

\`\`\`xml
<item>
  <title>Tips &amp; Tricks</title>
  <link>https://blog.example.com/posts/tips-and-tricks</link>
  <guid isPermaLink="true">https://blog.example.com/posts/tips-and-tricks</guid>
  <pubDate>Thu, 05 Mar 2026 09:30:00 GMT</pubDate>
  <description>Ten small habits that save time.</description>
</item>
\`\`\`

(The exercises build the same markup without the line breaks.)

### Three rules that matter

1. **Escape** every piece of text with XML entities (\`&amp; &lt; &gt; &quot; &apos;\`). A title with a bare \`&\` makes the whole feed invalid, and readers drop it.
2. **Absolute URLs.** A feed is read far away from your site, so \`/posts/x\` has no base to resolve against. Join the site's base URL carefully so you never end up with a double slash or a missing one.
3. **Standard dates.** RSS uses RFC 822 style dates, which JavaScript produces with \`toUTCString()\`. Sitemaps use ISO dates, \`toISOString().slice(0, 10)\`. Both are UTC, so the output does not depend on the server's timezone.

### Worked example: joining URLs

\`\`\`js
function absoluteUrl(base, path) {
  return base.replace(/\\/+$/, '') + '/' + path.replace(/^\\/+/, '');
}
absoluteUrl('https://blog.example.com/', '/posts/hi'); // 'https://blog.example.com/posts/hi'
\`\`\`

The first \`replace\` strips trailing slashes from the base, the second strips leading slashes from the path, and exactly one \`/\` is put between them. It works for every combination of "with" and "without" slashes, and keeps a base path like \`/blog\`.

### Common mistakes

- Escaping the title but not the description or the URLs.
- Using \`toString()\` or \`toLocaleString()\` for dates.
- Listing drafts in the sitemap, which tells search engines about pages that 404.
- Generating the feed from the newest *updated* posts instead of the newest *published* ones.
`, [
  quiz({
    slug: 'quiz-absolute-urls',
    prompt: 'Why must every link in the RSS feed be an absolute URL like `https://blog.example.com/posts/hi` rather than `/posts/hi`?',
    options: [
      'Feed readers show items outside your site, so a relative path has no base to resolve against',
      'XML forbids the `/` character at the start of text, so relative paths would make the whole feed invalid',
      'Absolute URLs are shorter',
      'Relative URLs are always slower to load',
    ],
    answer: 0,
    hints: ['Where is the feed actually displayed?'],
    explanation: 'A feed reader fetches the XML and displays it in its own app. Without the scheme and host, it cannot know which site `/posts/hi` belongs to.',
  }),
  outputEx({
    slug: 'output-feed-dates',
    prompt: 'Predict exactly what this prints.',
    code: code`
      const at = Date.UTC(2026, 2, 5, 9, 30);
      console.log(new Date(at).toUTCString());
      console.log(new Date(at).toISOString());
      console.log(new Date(at).toISOString().slice(0, 10));
      console.log(new Date(Date.UTC(2026, 0, 1)).toUTCString());
    `,
    hints: ['Months in `Date.UTC` start at 0.', '`toUTCString` uses the form `Day, DD Mon YYYY HH:MM:SS GMT`.'],
    explanation: '`Date.UTC(2026, 2, ...)` is March, because months are zero-based. `toUTCString()` gives the RFC 822 style RSS expects, and the first 10 characters of `toISOString()` are the sitemap date. Both are in UTC, so the output never changes with the server\'s timezone.',
    skills: ['timestamps'],
  }),
  fnEx({
    slug: 'escape-xml',
    title: 'Escape XML',
    prompt: 'Export `escapeXml(s)`: replace `&` with `&amp;` (first), `<` with `&lt;`, `>` with `&gt;`, `"` with `&quot;` and `\'` with `&apos;`.',
    fn: 'escapeXml',
    starter: S('escapeXml(s)'),
    solution: ESCAPE_XML,
    cases: [
      { args: ['Tips & Tricks'], expect: 'Tips &amp; Tricks' },
      { args: ['<b>"Hi"</b>'], expect: '&lt;b&gt;&quot;Hi&quot;&lt;/b&gt;' },
      { args: ["Ada's post"], expect: 'Ada&apos;s post' },
      { args: ['a=1&b=2'], expect: 'a=1&amp;b=2' },
    ],
    hints: ['Same idea as `escapeHtml`, with `&apos;` for the single quote.', "Chain `.replace(/&/g, '&amp;')` first, then `<`, `>`, `\"` and `'`, so the `&` of the new entities is not escaped twice."],
    explanation: 'XML parsers reject a document with a bare `&` or `<`, so one unescaped title breaks the entire feed for every subscriber. `&apos;` is a predefined XML entity, so it is safe in any XML reader.',
    skills: ['injection-defense'],
  }),
  fnEx({
    slug: 'absolute-url',
    title: 'Join a base URL and a path',
    prompt: 'Export `absoluteUrl(base, path)`: remove trailing slashes from `base`, remove leading slashes from `path`, and join them with exactly one `/`.',
    fn: 'absoluteUrl',
    starter: S('absoluteUrl(base, path)'),
    solution: ABSOLUTE_URL,
    cases: [
      { args: ['https://blog.example.com/', '/posts/x'], expect: 'https://blog.example.com/posts/x' },
      { args: ['https://blog.example.com', 'posts/x'], expect: 'https://blog.example.com/posts/x' },
      { args: ['https://x.dev/blog/', '/tags/sql'], expect: 'https://x.dev/blog/tags/sql' },
      { args: ['https://x.dev//', '//feed.xml'], expect: 'https://x.dev/feed.xml' },
      { args: ['https://x.dev', ''], expect: 'https://x.dev/' },
    ],
    hints: ['Two anchored `replace` calls, then concatenate with `/`.', "`base.replace(/\\/+$/, '') + '/' + path.replace(/^\\/+/, '')`."],
    explanation: 'Normalizing both sides makes the join correct whether or not the configured base or the path has slashes. Unlike `new URL(path, base)`, it keeps a base path like `/blog` even when the path starts with `/`.',
  }),
  stepsEx({
    slug: 'worked-rss-item',
    title: 'Building an RSS item',
    prompt: 'Build the item for `{ title: "Q&A: <SQL>", slug: "q-and-a-sql", publishedAt: Date.UTC(2026, 2, 5, 9, 30), summary: "Your questions" }` on `https://blog.example.com/`.',
    steps: [
      { text: 'Title first: escape it with `escapeXml`.',
        question: 'What goes inside `<title>`?', options: ['`Q&amp;A: &lt;SQL&gt;`', '`Q&A: <SQL>`', '`Q-and-A-SQL`'], answer: 0 },
      { text: 'The title becomes `Q&amp;A: &lt;SQL&gt;`. Next, the link: `absoluteUrl(base, "/posts/" + slug)`.',
        question: 'What is the link?', options: ['`https://blog.example.com/posts/q-and-a-sql`', '`https://blog.example.com//posts/q-and-a-sql`', '`/posts/q-and-a-sql`'], answer: 0 },
      { text: 'The link is used twice: in `<link>` and in `<guid isPermaLink="true">`, so readers can recognize the item if its title changes. Next comes the date.',
        question: 'What goes in `<pubDate>`?', options: ['`Thu, 05 Mar 2026 09:30:00 GMT`', '`2026-03-05T09:30:00.000Z`', '`3/5/2026, 9:30:00 AM`'], answer: 0 },
      { text: '`toUTCString()` gives the RFC 822 style date. The finished item:\n\n```xml\n<item><title>Q&amp;A: &lt;SQL&gt;</title><link>https://blog.example.com/posts/q-and-a-sql</link><guid isPermaLink="true">https://blog.example.com/posts/q-and-a-sql</guid><pubDate>Thu, 05 Mar 2026 09:30:00 GMT</pubDate><description>Your questions</description></item>\n```' },
    ],
    hints: ['Escape text, make URLs absolute, format dates in UTC.'],
    explanation: 'Each field follows one of the three rules: text is escaped, URLs are absolute, dates are UTC in the format the spec names. A stable `guid` lets feed readers avoid showing the same post twice.',
  }),
  fnEx({
    slug: 'rss-item',
    title: 'One RSS item',
    prompt: 'Export `rssItem(post, baseUrl)` (include `escapeXml` and `absoluteUrl`). `post` is `{ title, slug, publishedAt, summary }`. Return, with no whitespace between tags: `<item><title>T</title><link>L</link><guid isPermaLink="true">L</guid><pubDate>D</pubDate><description>S</description></item>`, where T and S are escaped, L is the escaped absolute URL of `/posts/<slug>`, and D is `toUTCString()` of `publishedAt`.',
    fn: 'rssItem',
    starter: S('rssItem(post, baseUrl)'),
    solution: `${ESCAPE_XML}

${ABSOLUTE_URL}

${RSS_ITEM}`,
    cases: [
      { args: [{ title: 'Q&A: <SQL>', slug: 'q-and-a-sql', publishedAt: Date.UTC(2026, 2, 5, 9, 30), summary: 'Your questions' }, 'https://blog.example.com/'],
        expect: '<item><title>Q&amp;A: &lt;SQL&gt;</title><link>https://blog.example.com/posts/q-and-a-sql</link><guid isPermaLink="true">https://blog.example.com/posts/q-and-a-sql</guid><pubDate>Thu, 05 Mar 2026 09:30:00 GMT</pubDate><description>Your questions</description></item>' },
      { args: [{ title: 'Hi', slug: 'hi', publishedAt: Date.UTC(2025, 11, 31, 23, 59, 59), summary: "It's \"new\"" }, 'https://x.dev/blog'],
        expect: '<item><title>Hi</title><link>https://x.dev/blog/posts/hi</link><guid isPermaLink="true">https://x.dev/blog/posts/hi</guid><pubDate>Wed, 31 Dec 2025 23:59:59 GMT</pubDate><description>It&apos;s &quot;new&quot;</description></item>' },
      { args: [{"title":"Tom & Jerry's <best>","slug":"tom-jerry","publishedAt":1709208000000,"summary":"A \"quote\""},"https://x.dev//"], expect: "<item><title>Tom &amp; Jerry&apos;s &lt;best&gt;</title><link>https://x.dev/posts/tom-jerry</link><guid isPermaLink=\"true\">https://x.dev/posts/tom-jerry</guid><pubDate>Thu, 29 Feb 2024 12:00:00 GMT</pubDate><description>A &quot;quote&quot;</description></item>", label: "edge: every escape, extra slashes, a leap day" },
    ],
    hints: ['Compute the link once and use it twice.', "`const link = escapeXml(absoluteUrl(baseUrl, '/posts/' + post.slug))` is used twice; the date is `new Date(post.publishedAt).toUTCString()`, and title and summary are escaped."],
    explanation: 'Building the item from small, escaped pieces keeps the XML valid whatever the writer typed. The permalink `guid` is what feed readers use to tell items apart.',
    skills: ['injection-defense', 'timestamps'],
  }),
  spotEx({
    slug: 'spot-pubdate',
    title: 'Dates that depend on the server',
    prompt: 'Feed validators reject the feed: `pubDate` comes out like `Thu Mar 05 2026 10:30:00 GMT+0100 (Central European Standard Time)`, and it changed when the server moved regions. Click the faulty line.',
    code: code`
      function rssItem(post, base) {
        const link = escapeXml(absoluteUrl(base, '/posts/' + post.slug));
        return '<item><title>' + escapeXml(post.title) + '</title>' +
          '<link>' + link + '</link>' +
          '<pubDate>' + new Date(post.publishedAt).toString() + '</pubDate></item>';
      }`,
    bugLines: [5],
    hints: ['Which Date method always formats in UTC with the RFC 822 layout?'],
    explanation: 'Line 5 uses `toString()`, which formats in the server\'s local timezone in a layout RSS does not accept. `toUTCString()` gives `Thu, 05 Mar 2026 09:30:00 GMT` everywhere.',
    skills: ['debugging', 'timestamps'],
  }),
  fnEx({
    slug: 'build-rss',
    title: 'The whole feed',
    prompt: `Export \`buildRss(site, posts, limit = 20)\` (include \`escapeXml\`, \`absoluteUrl\` and \`rssItem\`). \`site\` is \`{ title, url, description }\`. Use only published posts (\`status === 'published'\`), newest \`publishedAt\` first, at most \`limit\`. Return, with no whitespace between tags:

\`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>T</title><link>U</link><description>D</description><lastBuildDate>NEWEST</lastBuildDate>ITEMS</channel></rss>\`

T, U and D are escaped. \`lastBuildDate\` is the newest item's \`toUTCString()\` and is left out entirely when there are no items.`,
    fn: 'buildRss',
    starter: S('buildRss(site, posts, limit = 20)'),
    solution: `${ESCAPE_XML}

${ABSOLUTE_URL}

${RSS_ITEM}

export function buildRss(site, posts, limit = 20) {
  const items = posts.filter((p) => p.status === 'published').sort((a, b) => b.publishedAt - a.publishedAt).slice(0, limit);
  const last = items.length ? '<lastBuildDate>' + new Date(items[0].publishedAt).toUTCString() + '</lastBuildDate>' : '';
  return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>' +
    '<title>' + escapeXml(site.title) + '</title><link>' + escapeXml(site.url) + '</link>' +
    '<description>' + escapeXml(site.description) + '</description>' + last +
    items.map((p) => rssItem(p, site.url)).join('') + '</channel></rss>';
}`,
    cases: [
      { args: [{ title: 'Dev & Data', url: 'https://b.example', description: 'Notes' }, [
        { title: 'Old', slug: 'old', status: 'published', publishedAt: Date.UTC(2026, 0, 1), summary: 'o' },
        { title: 'Draft', slug: 'draft', status: 'draft', publishedAt: null, summary: 'd' },
        { title: 'New', slug: 'new', status: 'published', publishedAt: Date.UTC(2026, 1, 1), summary: 'n' },
      ], 1], expect: '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Dev &amp; Data</title><link>https://b.example</link><description>Notes</description><lastBuildDate>Sun, 01 Feb 2026 00:00:00 GMT</lastBuildDate><item><title>New</title><link>https://b.example/posts/new</link><guid isPermaLink="true">https://b.example/posts/new</guid><pubDate>Sun, 01 Feb 2026 00:00:00 GMT</pubDate><description>n</description></item></channel></rss>' },
      { args: [{ title: 'Empty', url: 'https://e.example', description: 'Nothing yet' }, []], expect: '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Empty</title><link>https://e.example</link><description>Nothing yet</description></channel></rss>' },
      { args: [{"title":"B&B","url":"https://b.example","description":"d"},[{"title":"One","slug":"one","status":"published","publishedAt":1000,"summary":"s"},{"title":"Two","slug":"two","status":"published","publishedAt":3000,"summary":"s"},{"title":"Three","slug":"three","status":"published","publishedAt":2000,"summary":"s"},{"title":"D","slug":"d","status":"draft","publishedAt":null,"summary":"s"}],2], expect: "<?xml version=\"1.0\" encoding=\"UTF-8\"?><rss version=\"2.0\"><channel><title>B&amp;B</title><link>https://b.example</link><description>d</description><lastBuildDate>Thu, 01 Jan 1970 00:00:03 GMT</lastBuildDate><item><title>Two</title><link>https://b.example/posts/two</link><guid isPermaLink=\"true\">https://b.example/posts/two</guid><pubDate>Thu, 01 Jan 1970 00:00:03 GMT</pubDate><description>s</description></item><item><title>Three</title><link>https://b.example/posts/three</link><guid isPermaLink=\"true\">https://b.example/posts/three</guid><pubDate>Thu, 01 Jan 1970 00:00:02 GMT</pubDate><description>s</description></item></channel></rss>", label: "edge: the limit keeps the newest published posts" },
    ],
    hints: ['Filter, sort, slice, then map each post through `rssItem`.', "Sort a copy by `publishedAt` descending, `slice(0, limit)`, map through `rssItem`, and wrap the joined items in the channel header and footer."],
    explanation: 'Feed readers poll often, so the feed lists only the newest few published posts. `lastBuildDate` tells readers when the content last changed, and omitting it for an empty feed keeps the document honest.',
    skills: ['data-transformation', 'injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-sitemap',
    title: 'Sitemap entries',
    prompt: 'Arrange the lines that build a minimal sitemap: the home page plus every published post, with escaped locations.',
    lines: [
      "const urls = [absoluteUrl(base, '/')];",
      'for (const p of posts) {',
      "  if (p.status !== 'published') continue;",
      "  urls.push(absoluteUrl(base, '/posts/' + p.slug));",
      '}',
      "const body = urls.map((u) => '<url><loc>' + escapeXml(u) + '</loc></url>').join('');",
      'return \'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\' + body + \'</urlset>\';',
    ],
    distractors: ["const body = urls.map((u) => '<url><loc>' + u + '</loc></url>').join('');"],
    hints: ['Collect URLs first, then turn them into XML.'],
    explanation: 'Gathering plain URLs first and converting them to XML in one place means escaping happens exactly once. The distractor skips escaping, so a URL with `&` in it would make the sitemap invalid.',
  }),
  fillEx({
    slug: 'fill-feed-dates',
    title: 'Feed date formats',
    prompt: 'Complete the two date formats: RSS `pubDate` and sitemap `lastmod` (`YYYY-MM-DD`).',
    template: 'const pubDate = new Date(p.publishedAt).___();\nconst lastmod = new Date(p.updatedAt).toISOString().slice(0, ___);',
    blanks: [['toUTCString'], ['10']],
    hints: ['`YYYY-MM-DD` is 10 characters.'],
    explanation: '`toUTCString()` produces the RSS style, and the first 10 characters of an ISO string are the date. Both use UTC, so the output is the same on any server.',
  }),
  fnEx({
    slug: 'build-sitemap',
    title: 'Build the sitemap',
    prompt: `Export \`buildSitemap(baseUrl, posts, tags)\` (include \`escapeXml\` and \`absoluteUrl\`). Return, with no whitespace between tags:

\`${SITEMAP_HEAD}\` then the home page \`<url><loc>BASE/</loc></url>\`, then each **published** post (newest \`publishedAt\` first) as \`<url><loc>BASE/posts/SLUG</loc><lastmod>YYYY-MM-DD</lastmod></url>\` using \`updatedAt\`, then each tag (alphabetical) as \`<url><loc>BASE/tags/NAME</loc></url>\`, then \`</urlset>\`. Escape every location.`,
    fn: 'buildSitemap',
    starter: S('buildSitemap(baseUrl, posts, tags)'),
    solution: `${ESCAPE_XML}

${ABSOLUTE_URL}

${BUILD_SITEMAP}`,
    cases: [
      { args: ['https://b.example/', [
        { slug: 'first', status: 'published', publishedAt: 100, updatedAt: Date.UTC(2026, 0, 2, 12) },
        { slug: 'wip', status: 'draft', publishedAt: null, updatedAt: 5 },
        { slug: 'second', status: 'published', publishedAt: 200, updatedAt: Date.UTC(2026, 1, 3) },
      ], ['sql', 'node']], expect: SITEMAP_HEAD + '<url><loc>https://b.example/</loc></url><url><loc>https://b.example/posts/second</loc><lastmod>2026-02-03</lastmod></url><url><loc>https://b.example/posts/first</loc><lastmod>2026-01-02</lastmod></url><url><loc>https://b.example/tags/node</loc></url><url><loc>https://b.example/tags/sql</loc></url></urlset>' },
      { args: ['https://b.example', [], []], expect: SITEMAP_HEAD + '<url><loc>https://b.example/</loc></url></urlset>' },
      { args: ["https://b.example",[{"slug":"a&b","status":"published","publishedAt":5,"updatedAt":1767916800000}],["z-tag","a-tag"]], expect: "<?xml version=\"1.0\" encoding=\"UTF-8\"?><urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\"><url><loc>https://b.example/</loc></url><url><loc>https://b.example/posts/a&amp;b</loc><lastmod>2026-01-09</lastmod></url><url><loc>https://b.example/tags/a-tag</loc></url><url><loc>https://b.example/tags/z-tag</loc></url></urlset>", label: "edge: escaped locations and unsorted tags" },
    ],
    hints: ['Build an array of `<url>` strings, then join.', 'Sort a copy of `tags`, not the original.'],
    explanation: 'The sitemap lists every public page exactly once, and `lastmod` tells crawlers which pages changed since their last visit. Leaving drafts out avoids pointing search engines at pages that return 404.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'rss-items-from-db',
    title: 'Challenge: feed items from the database',
    difficulty: 3,
    prompt: `Export \`rssItemsFromDb(db, baseUrl, limit)\`. Load the newest published posts (\`published_at\` descending, then id descending, at most \`limit\`) and return their items concatenated, each built as:

\`<item><title>T</title><link>L</link><guid isPermaLink="true">L</guid><pubDate>D</pubDate>CATEGORIES<description>S</description></item>\`

- T: escaped title. L: escaped absolute URL of \`/posts/<slug>\`. D: \`toUTCString()\` of \`published_at\`.
- CATEGORIES: one \`<category>NAME</category>\` per tag on the post, alphabetical, escaped (nothing if no tags).
- S: the first paragraph of \`body_md\` (text before the first blank line), with its lines trimmed and joined by single spaces, escaped.`,
    starter: S('rssItemsFromDb(db, baseUrl, limit)'),
    solution: `${ESCAPE_XML}

${ABSOLUTE_URL}

export function rssItemsFromDb(db, baseUrl, limit) {
  const posts = db.prepare("SELECT id, title, slug, body_md, published_at FROM posts WHERE status = 'published' ORDER BY published_at DESC, id DESC LIMIT ?").all(limit);
  const tagsOf = db.prepare('SELECT t.name FROM post_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.post_id = ? ORDER BY t.name');
  return posts.map((p) => {
    const link = escapeXml(absoluteUrl(baseUrl, '/posts/' + p.slug));
    const cats = tagsOf.all(p.id).map((r) => '<category>' + escapeXml(r.name) + '</category>').join('');
    const firstPara = p.body_md.split(/\\r?\\n\\s*\\r?\\n/)[0].split(/\\r?\\n/).map((l) => l.trim()).filter(Boolean).join(' ');
    return '<item><title>' + escapeXml(p.title) + '</title><link>' + link + '</link><guid isPermaLink="true">' + link + '</guid>' +
      '<pubDate>' + new Date(p.published_at).toUTCString() + '</pubDate>' + cats +
      '<description>' + escapeXml(firstPara) + '</description></item>';
  }).join('');
}`,
    tests: [
      t('builds items newest first', `${has('rssItemsFromDb')} ${BLOG} const a = addPost({ title: 'Old', slug: 'old', body: 'First para\\nwraps here.\\n\\nSecond para.', status: 'published', publishedAt: Date.UTC(2026, 0, 1) }); const b = addPost({ title: 'Q&A', slug: 'q-a', body: 'Use <b> & enjoy', status: 'published', publishedAt: Date.UTC(2026, 1, 1) }); addPost({ title: 'Hidden', status: 'draft' }); tagPost(a, 'sql', 'beginner'); assert.equal(mod.rssItemsFromDb(db, 'https://b.example/', 10), '<item><title>Q&amp;A</title><link>https://b.example/posts/q-a</link><guid isPermaLink="true">https://b.example/posts/q-a</guid><pubDate>Sun, 01 Feb 2026 00:00:00 GMT</pubDate><description>Use &lt;b&gt; &amp; enjoy</description></item>' + '<item><title>Old</title><link>https://b.example/posts/old</link><guid isPermaLink="true">https://b.example/posts/old</guid><pubDate>Thu, 01 Jan 2026 00:00:00 GMT</pubDate><category>beginner</category><category>sql</category><description>First para wraps here.</description></item>');`),
      t('limit and ties', `${has('rssItemsFromDb')} ${BLOG} addPost({ title: 'A', slug: 'a', status: 'published', publishedAt: 5 }); addPost({ title: 'B', slug: 'b', status: 'published', publishedAt: 5 }); const out = mod.rssItemsFromDb(db, 'https://b.example', 1); assert.ok(out.includes('/posts/b<'), 'the higher id wins a tie'); assert.equal((out.match(/<item>/g) || []).length, 1);`),
      t('no posts', `${has('rssItemsFromDb')} ${BLOG} assert.equal(mod.rssItemsFromDb(db, 'https://b.example', 5), '');`),
    ],
    hints: ['One query for posts, one prepared query for each post\'s tags (or a GROUP_CONCAT).', 'Split the body on a blank line to get the first paragraph.', 'Escape titles, tags, descriptions and links.'],
    explanation: 'This joins the whole course together: the published filter from the workflow, tags from the join table, the first paragraph as plain text, and XML escaping at the edge. Ordering by `published_at` then id gives the same feed on every request, which feed readers rely on to detect new items.',
    skills: ['sql-joins', 'injection-defense'],
  }),
  codeEx({
    slug: 'sitemap-from-db',
    title: 'Sitemap from the database',
    prompt: 'Export `sitemapFromDb(db, baseUrl)` (include `escapeXml` and `absoluteUrl`). Load published posts (`published_at` descending, then id descending) with `slug` and `updated_at`, and the names of tags that have at least one **published** post (alphabetical). Return the same XML as `buildSitemap`: the header, the home page, each post with `<lastmod>` from `updated_at`, each tag page, then `</urlset>`.',
    starter: S('sitemapFromDb(db, baseUrl)'),
    solution: `${ESCAPE_XML}

${ABSOLUTE_URL}

export function sitemapFromDb(db, baseUrl) {
  const loc = (path) => '<loc>' + escapeXml(absoluteUrl(baseUrl, path)) + '</loc>';
  const posts = db.prepare("SELECT slug, updated_at FROM posts WHERE status = 'published' ORDER BY published_at DESC, id DESC").all();
  const tags = db.prepare("SELECT DISTINCT t.name FROM tags t JOIN post_tags pt ON pt.tag_id = t.id JOIN posts p ON p.id = pt.post_id WHERE p.status = 'published' ORDER BY t.name").all();
  const urls = ['<url>' + loc('/') + '</url>'];
  for (const p of posts) urls.push('<url>' + loc('/posts/' + p.slug) + '<lastmod>' + new Date(p.updated_at).toISOString().slice(0, 10) + '</lastmod></url>');
  for (const t of tags) urls.push('<url>' + loc('/tags/' + t.name) + '</url>');
  return '${SITEMAP_HEAD}' + urls.join('') + '</urlset>';
}`,
    tests: [
      t('posts and tags with published content', `${has('sitemapFromDb')} ${BLOG} const a = addPost({ slug: 'first', status: 'published', publishedAt: 1, updatedAt: Date.UTC(2026, 0, 2) }); const b = addPost({ slug: 'second', status: 'published', publishedAt: 2, updatedAt: Date.UTC(2026, 1, 3) }); const d = addPost({ slug: 'wip', status: 'draft' }); tagPost(a, 'sql'); tagPost(b, 'sql', 'node'); tagPost(d, 'secret'); assert.equal(mod.sitemapFromDb(db, 'https://b.example'), '${SITEMAP_HEAD}<url><loc>https://b.example/</loc></url><url><loc>https://b.example/posts/second</loc><lastmod>2026-02-03</lastmod></url><url><loc>https://b.example/posts/first</loc><lastmod>2026-01-02</lastmod></url><url><loc>https://b.example/tags/node</loc></url><url><loc>https://b.example/tags/sql</loc></url></urlset>');`),
      t('empty blog', `${has('sitemapFromDb')} ${BLOG} assert.equal(mod.sitemapFromDb(db, 'https://b.example/'), '${SITEMAP_HEAD}<url><loc>https://b.example/</loc></url></urlset>');`),
      t('no published posts and draft-only tags', `${has('sitemapFromDb')} ${BLOG} const d = addPost({ slug: 'wip', status: 'draft' }); tagPost(d, 'secret'); assert.equal(mod.sitemapFromDb(db, 'https://b.example/'), '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://b.example/</loc></url></urlset>');`),
    ],
    hints: ['`SELECT DISTINCT` with joins to published posts finds the live tags.', "Run two queries (published posts, then live tag names) and pass their rows into the same `<url>` builder you used for `buildSitemap`."],
    explanation: 'The query decides what is public, the same way the feed does, so a tag used only by drafts (`secret`) never appears in search engines. The XML assembly is identical to `buildSitemap`, now fed by real data.',
    reviewOf: ref(M, 'feeds', 'rss-items-from-db'),
    skills: ['sql-joins', 'injection-defense'],
  }),
]);

export default module_(M, 'Roles, RSS & Sitemaps', [roles, feeds]);
