import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole blog and CMS, reviewed through the teaching-method formats.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about the blog and CMS you built. **Answer it in your head, or out loud, before you flip.** Pulling the answer out of memory is the practice. Rereading old solutions feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *An author fixes a typo in the title of a published post. What happens to its slug?*

1. Commit to an answer first, for example "the slug is regenerated from the new title".
2. Flip: the slug **stays the same**. Only drafts follow their title; a public post's slug changes only on purpose, and then the old slug becomes a redirect.
3. You were wrong, so press **Again**. That mistake is exactly the one that breaks every existing link to a post, which is why the card is worth repeating.

The cards follow the project in order: posts and workflow, markdown, tags and search, comments, roles and feeds.

### Common mistakes

- Flipping immediately. Without a committed answer there was no retrieval.
- Rating "Got it" for something you only recognized after flipping. Recognition is not recall.
- Skipping cards that feel easy. Quick, confident answers are cheap to confirm.
`, [
  flashcard({ slug: 'card-stored-slug', front: 'Why is a post\'s slug stored instead of computed from the title on each request, and what happens when a published post\'s slug does change?', back: 'So title edits never change the URL. When the slug is changed on purpose, the old slug is kept as a redirect so old links still work.', explanation: 'URLs are promises to everyone who linked to the post; storing the slug and recording redirects keeps them.' }),
  flashcard({ slug: 'card-hasown-table', front: 'Why does `nextStatus` call `Object.hasOwn(TRANSITIONS, action)` before reading the row?', back: 'Action names come from requests. Without it, inherited names like `constructor` or `toString` find a prototype function and the code throws or misbehaves.', explanation: 'An own-property check turns any unknown action into a clean `null`.' }),
  flashcard({ slug: 'card-published-at', front: 'A post is unpublished and published again. What happens to `published_at`, and how is that written in SQL?', back: 'It keeps the first publication time: `published_at = COALESCE(published_at, ?)`.', explanation: 'Archives and feeds stay stable; republishing does not make an old post look new.' }),
  flashcard({ slug: 'card-escape-first', front: 'What is the one ordering rule that makes the markdown renderer safe?', back: 'Escape the user\'s text first, then insert the renderer\'s own tags. The only tags in the output are ones the renderer added.', explanation: 'Escaping after markup would either escape your own tags or leave the user\'s.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-url-allowlist', front: 'Which link URLs does `safeUrl` accept?', back: '`http(s)://` with a host, `mailto:`, a path starting with one `/` (not `//`), or a `#fragment`. Everything else, including `javascript:`, `data:` and anything with whitespace, returns `null`.', explanation: 'An allowlist rejects tricks nobody predicted, which a denylist cannot do.' }),
  flashcard({ slug: 'card-relational-division', front: 'How do you find posts that have **every** tag in a list with one query?', back: 'Filter links to `t.name IN (?, ?, ...)`, `GROUP BY p.id`, then `HAVING COUNT(DISTINCT t.id) = ?` with the number of wanted tags.', explanation: 'Grouping counts how many of the wanted tags each post matched; only full matches survive.', skills: ['sql-aggregation'] }),
  flashcard({ slug: 'card-keyset', front: 'What does the keyset condition for "the page after this cursor" look like, and why the `id` part?', back: '`published_at < ? OR (published_at = ? AND id < ?)` with `ORDER BY published_at DESC, id DESC`. The id breaks ties, so posts published at the same moment are neither skipped nor repeated.', explanation: 'The cursor marks an exact position in a total order.', skills: ['pagination'] }),
  flashcard({ slug: 'card-redact-comment', front: 'What happens when a comment that has replies is deleted? And when its last reply is deleted later?', back: 'It is redacted to `[deleted]` so the replies stay attached. When the last reply goes, the placeholder is removed too, walking up the thread.', explanation: 'Threads stay readable and never fill up with empty shells.' }),
  flashcard({ slug: 'card-author-edit', front: 'Exactly when may an author edit a post?', back: 'When they wrote it **and** it is still a `draft`. Editors and admins may edit any post.', explanation: 'Ownership alone is not enough: once a draft is in review, the author must not change it under the editor.', skills: ['authorization'] }),
  flashcard({ slug: 'card-feed-dates', front: 'Which date formats do the RSS feed and the sitemap use, and how do you produce them?', back: 'RSS `pubDate` uses RFC 822 style: `toUTCString()`. Sitemap `lastmod` uses `YYYY-MM-DD`: `toISOString().slice(0, 10)`. Both are UTC.', explanation: 'UTC formats give the same output on any server, whatever its timezone.', skills: ['timestamps'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a working piece of the project, scrambled. You put them back in order. It isolates **structure**: which check runs first, what must be computed before it is used, and what belongs inside a transaction. You do not have to recall every bit of syntax.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: the start of \`addComment\`. Scrambled:

\`\`\`js
if (post.status !== 'published') return { ok: false, error: 'comments_closed' };
const post = db.prepare('SELECT status FROM posts WHERE id = ?').get(postId);
if (!post) return { ok: false, error: 'post_not_found' };
\`\`\`

Reasoning: both checks read \`post\`, so loading it comes first. Reading \`post.status\` on a missing post would throw, so the existence check must come before the status check. Each line depends on the one before it, which gives exactly one valid order.

### Common mistakes

- Ignoring indentation. Deeper lines live inside a block.
- Putting a write before the checks that protect it.
- Picking a distractor that "looks simpler" without asking what it changes, for example a LIKE pattern built from the raw query.
`, [
  parsonsEx({
    slug: 'parsons-slugify', title: 'Slugify',
    prompt: 'Arrange `slugify` so that `"Café & Crêpes!"` becomes `"cafe-and-crepes"`.',
    lines: [
      'function slugify(title) {',
      "  const s = String(title).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase()",
      "    .replace(/&/g, ' and ')",
      "    .replace(/[^a-z0-9]+/g, '-')",
      "    .replace(/^-+|-+$/g, '');",
      "  return s.slice(0, 60).replace(/-+$/, '') || 'untitled';",
      '}',
    ],
    distractors: ["    .replace(/[^a-z0-9]+/g, '');"],
    hints: ['The `&` must become a word before punctuation is turned into dashes.', 'The chain ends at the line with a semicolon.'],
    explanation: 'Canonicalize letters, translate `&`, collapse separators into dashes, then trim the ends. The distractor deletes separators instead of replacing them, so words would run together.',
    skills: ['regex-basics'],
  }),
  parsonsEx({
    slug: 'parsons-next-status', title: 'Workflow lookup',
    prompt: 'Arrange `nextStatus` so unknown actions and illegal moves both return `null`.',
    lines: [
      'function nextStatus(status, action) {',
      '  if (!Object.hasOwn(TRANSITIONS, action)) return null;',
      '  const t = TRANSITIONS[action];',
      '  return t.from.includes(status) ? t.to : null;',
      '}',
    ],
    distractors: ['  return t.from.includes(t.to) ? t.to : null;'],
    hints: ['Reject unknown actions before reading the row.'],
    explanation: 'The own-property check guards the lookup; the row\'s `from` list decides legality. The distractor tests the target status against `from`, which refuses almost every move.',
  }),
  parsonsEx({
    slug: 'parsons-safe-search', title: 'Literal title search',
    prompt: 'Arrange a title search that treats `%`, `_` and `!` in the query as literal characters.',
    lines: [
      'function searchTitles(db, q) {',
      "  const escaped = q.replace(/[!%_]/g, (c) => '!' + c);",
      "  const pattern = '%' + escaped + '%';",
      "  return db.prepare(\"SELECT id, title FROM posts WHERE status = 'published' AND title LIKE ? ESCAPE '!'\").all(pattern);",
      '}',
    ],
    distractors: ["  const pattern = '%' + q + '%';"],
    hints: ['Escape, wrap, bind.'],
    explanation: 'Escaping comes before wrapping in wildcards, and the pattern is bound with a placeholder. The distractor wraps the raw query, so `100%` would match "100 days".',
    skills: ['injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-public-thread', title: 'The public thread',
    prompt: 'Arrange the lines that nest approved comments and hide replies whose parent is not shown.',
    lines: [
      'const rows = loadApproved(db, postId); // ordered by created_at, id',
      'const nodes = new Map(rows.map((r) => [r.id, { id: r.id, body: r.body, replies: [] }])), roots = [];',
      'for (const r of rows) {',
      '  if (r.parent_id === null) roots.push(nodes.get(r.id));',
      '  else if (nodes.has(r.parent_id)) nodes.get(r.parent_id).replies.push(nodes.get(r.id));',
      '}',
      'return roots;',
    ],
    distractors: ['  else roots.push(nodes.get(r.id));'],
    hints: ['Create every node before linking.', 'An `else if` must follow its `if`.'],
    explanation: 'All nodes exist before the loop, so parents are always found. A reply is attached only when its parent is visible. The distractor promotes hidden replies to the top level, which shows answers to removed spam.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-bulk-moderate', title: 'All-or-nothing bulk action',
    prompt: 'Arrange the core of `bulkModerate` so a single failing id rolls back the whole batch.',
    lines: [
      "db.exec('BEGIN');",
      'for (const id of unique) if (stmt.run(d.to, id, ...d.from).changes === 0) failed.push(id);',
      'if (failed.length) {',
      "  db.exec('ROLLBACK');",
      '  return { ok: false, failed };',
      '}',
      "db.exec('COMMIT');",
      'return { ok: true, count: unique.length };',
    ],
    hints: ['Decide between ROLLBACK and COMMIT only after every id has been tried.'],
    explanation: 'Every guarded update runs inside one transaction and failures are collected. Only then is the whole batch committed or rolled back, so the moderator never gets a half-applied action.',
    skills: ['sql-transactions'],
  }),
  parsonsEx({
    slug: 'parsons-feed-items', title: 'Choose feed items',
    prompt: 'Arrange `feedItems` so the feed shows the newest published posts first, at most `limit`.',
    lines: [
      'function feedItems(posts, baseUrl, limit) {',
      "  const live = posts.filter((p) => p.status === 'published');",
      '  live.sort((a, b) => b.publishedAt - a.publishedAt);',
      '  const newest = live.slice(0, limit);',
      "  return newest.map((p) => rssItem(p, baseUrl)).join('');",
      '}',
    ],
    distractors: ['  live.sort((a, b) => a.publishedAt - b.publishedAt);'],
    hints: ['Sort before you slice, or you keep the wrong posts.'],
    explanation: 'Filter to published posts, sort newest first, then take the first `limit`. The distractor sorts oldest first, so the feed would show the blog\'s first posts forever.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished piece of the project with a few blanks. Each blank is one decision: a method name, an operator, a SQL keyword, or a word in a rule. They sit between reading code and writing it.

Type exactly what belongs in each blank. Extra spaces do not matter. Code blanks are case-sensitive (SQL keywords accept either case); prose blanks are not.

### Worked example

\`\`\`js
const r = db.prepare('UPDATE comments SET status = ? WHERE id = ? AND status ___ (?, ?)')
  .run('rejected', id, 'pending', 'approved');
if (r.___ === 0) return refused();
\`\`\`

The guard must accept either of two current statuses, so the first blank is \`IN\`. The second blank reads how many rows the \`UPDATE\` matched; in \`node:sqlite\` that property is \`changes\`. Zero means the comment was missing or already in a status the decision does not allow.

### Common mistakes

- Typing a whole expression when the blank is one token.
- Forgetting UTC: \`toUTCString\` and \`toISOString\`, never the local-time methods.
- Mixing up \`&&\` and \`||\` in permission rules, which is one of the most common access-control bugs.
`, [
  fillEx({
    slug: 'fill-validate-slug', title: 'Custom slugs',
    prompt: 'Complete the slug rules in `validatePost`: a custom slug must match the pattern, and a missing slug is derived from the title.',
    template: "if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.___(input.slug)) errors.slug = 'invalid slug';\nconst slug = input.slug ?? ___(title);",
    blanks: [['test'], ['slugify']],
    hints: ['A regex method that returns a boolean.'],
    explanation: '`regex.test` checks the shape, and `slugify` produces the same shape from a title, so custom and generated slugs look alike.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-guarded-publish', title: 'Guarded publish',
    prompt: 'Complete the publish statement: keep the first publication date and only allow publishing from draft or in-review.',
    template: "UPDATE posts SET status = 'published', published_at = ___(published_at, ?)\nWHERE id = ? AND status ___ ('draft', 'in_review')",
    blanks: [['COALESCE', 'coalesce'], ['IN', 'in']],
    hints: ['One function returns its first non-NULL argument.'],
    explanation: '`COALESCE` keeps an existing `published_at` and only fills it the first time. `IN (...)` puts the legality check inside the write, so it cannot race.',
    skills: ['sql-transactions'],
  }),
  fillEx({
    slug: 'fill-render-order', title: 'The renderer\'s rules',
    prompt: 'Complete the two safety rules of the markdown renderer.',
    template: 'Escape the input ___ adding markup, and check link URLs against an ___ instead of a denylist.',
    blanks: [['before', 'first', 'prior to'], ['allowlist', 'allow list', 'allow-list']],
    mode: 'text',
    hints: ['One rule is about order; the other is about which URLs are accepted.'],
    explanation: 'Escaping first means the user cannot author tags. An allowlist accepts only known-good URL shapes and rejects everything else by default.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-all-tags', title: 'Posts with every tag',
    prompt: 'Complete the end of the "posts with all these tags" query.',
    template: "WHERE p.status = 'published' AND t.name ___ (?, ?)\nGROUP BY p.id\n___ COUNT(DISTINCT t.id) = 2",
    blanks: [['IN', 'in'], ['HAVING', 'having']],
    hints: ['`WHERE` filters rows; a different clause filters groups.'],
    explanation: '`IN` keeps only links to the wanted tags. `HAVING` filters the grouped posts, keeping those that matched both.',
    skills: ['sql-aggregation'],
  }),
  fillEx({
    slug: 'fill-keyset', title: 'After the cursor',
    prompt: 'Complete the keyset condition and its matching sort order.',
    template: "WHERE status = 'published' AND (published_at ___ ? OR (published_at = ? AND id < ?))\nORDER BY published_at DESC, ___ DESC",
    blanks: [['<'], ['id']],
    hints: ['The feed goes from newest to oldest.'],
    explanation: 'Newer-first paging continues with strictly older posts, and ties at the same timestamp continue with lower ids. The `ORDER BY` must use the same columns in the same direction.',
  }),
  fillEx({
    slug: 'fill-comment-rules', title: 'Comment rules',
    prompt: 'Complete the two comment rules from the project.',
    template: 'A comment that still has replies is ___ instead of deleted, and a banned word only counts when it appears as a whole ___.',
    blanks: [['redacted'], ['word']],
    mode: 'text',
    hints: ['Think of "[deleted]" and of "class" versus "ass".'],
    explanation: 'Redacting keeps replies attached to their parent. Whole-word matching avoids flagging innocent words that merely contain a banned one.',
  }),
  fillEx({
    slug: 'fill-author-rule', title: 'The author rule',
    prompt: 'Complete the last line of `canEditPost`.',
    template: "return user.role === 'author' ___ post.authorId === user.id && post.status === '___';",
    blanks: [['&&'], ['draft']],
    hints: ['Every condition must hold.'],
    explanation: 'All three conditions are required: the user is an author, they wrote the post, and it is still a draft. Using `||` anywhere here would let authors edit posts that are not theirs.',
    skills: ['authorization'],
  }),
  fillEx({
    slug: 'fill-rss-fields', title: 'RSS fields',
    prompt: 'Complete the date and link of an RSS item.',
    template: "'<pubDate>' + new Date(p.publishedAt).___() + '</pubDate>' +\n'<link>' + escapeXml(___(baseUrl, '/posts/' + p.slug)) + '</link>'",
    blanks: [['toUTCString'], ['absoluteUrl']],
    hints: ['Feeds are read away from your site, and dates must not depend on the server.'],
    explanation: '`toUTCString` gives the RFC 822 style RSS expects in UTC, and `absoluteUrl` turns the path into a full URL that a feed reader can open.',
    skills: ['timestamps'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each problem describes a **symptom**: an input and the wrong result it produced. Your job is to click the line that **causes** it, which is not always the line where the problem shows up.

A good routine:

1. Restate the symptom precisely: which input, what happened, what should have happened.
2. Trace the input through the code, line by line, tracking the values that matter (the status, the escaped string, the row count).
3. Stop at the first line where reality and intent diverge. That line is the cause.

### Worked example

\`\`\`js
function moderate(db, id, decision) {
  const d = DECISIONS[decision];
  const r = db.prepare('UPDATE comments SET status = ? WHERE id = ?').run(d.to, id);
  return { ok: r.changes === 1, status: d.to };
}
\`\`\`

Symptom: a comment already marked as spam can be approved again. Trace it: line 2 finds the \`approve\` row, line 3 updates by id alone, so any status is overwritten. Line 3 is the cause: it should also say \`AND status IN (...)\` with the decision's allowed source statuses.

### Common mistakes

- Clicking the line where the wrong value is finally displayed instead of where it was produced.
- Missing that a fix needs two lines changed (some problems here have two bug lines).
- Forgetting the project's conventions: escape first, UTC dates, guarded updates.
`, [
  spotEx({
    slug: 'spot-unique-slug-start', title: 'The second copy is number 1',
    prompt: 'Creating a second post called "Notes" gives it the slug `notes-1` instead of `notes-2`. Click the faulty line.',
    code: code`
      function uniqueSlug(base, taken) {
        const used = new Set(taken);
        if (!used.has(base)) return base;
        let n = 1;
        while (used.has(base + '-' + n)) n++;
        return base + '-' + n;
      }`,
    bugLines: [4],
    hints: ['Which number should the first suffix be?'],
    explanation: 'Line 4 starts counting at 1. The plain slug is the first copy, so suffixes start at 2.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-republish-date', title: 'Old posts jump to the top',
    prompt: 'After an editor unpublishes and republishes a post from 2024, it appears at the top of the archive dated today. Click the faulty line.',
    code: code`
      function publish(db, postId, now) {
        return db.prepare(
          "UPDATE posts SET status = 'published', published_at = ? " +
          "WHERE id = ? AND status IN ('draft', 'in_review', 'scheduled')"
        ).run(now, postId).changes === 1;
      }`,
    bugLines: [3],
    hints: ['What should happen to an existing `published_at`?'],
    explanation: 'Line 3 overwrites `published_at` every time. It should be `published_at = COALESCE(published_at, ?)` so the first publication date is kept.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-protocol-relative', title: 'Links that leave the site',
    prompt: 'A comment containing `[free stuff](//evil.example/x)` renders as a working link to another site. Click the faulty line.',
    code: code`
      function safeUrl(url) {
        const u = url.trim();
        if (/[\\s\\x00-\\x1f]/.test(u)) return null;
        if (/^https?:\\/\\/[^/]/i.test(u)) return u;
        if (u.startsWith('/')) return u;
        return null;
      }`,
    bugLines: [5],
    hints: ['How does a browser read a URL that starts with two slashes?'],
    explanation: 'Line 5 accepts anything starting with `/`, including `//evil.example`, which browsers treat as "same scheme, other host". It must also check `!u.startsWith("//")`.',
    skills: ['debugging', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-related-self', title: 'Every post is related to itself',
    prompt: 'The "Related posts" box always lists the current post first. Click the faulty line.',
    code: code`
      SELECT p.id, COUNT(*) AS shared
      FROM post_tags mine
      JOIN post_tags other ON other.tag_id = mine.tag_id
      JOIN posts p ON p.id = other.post_id
      WHERE mine.post_id = ? AND p.status = 'published'
      GROUP BY p.id
      ORDER BY shared DESC`,
    bugLines: [3],
    hints: ['Which pairs does the self-join produce for the post\'s own links?'],
    explanation: 'Line 3 pairs each of the post\'s tags with every link to that tag, including the post\'s own link, and the post shares all of its tags with itself. Add `AND other.post_id <> mine.post_id` to the join.',
    skills: ['debugging', 'sql-joins'],
  }),
  spotEx({
    slug: 'spot-keyset-ties', title: 'Missing posts between pages',
    prompt: 'Two posts were published at the same millisecond. When a page ends on the first of them, the second is never shown on any page. Click the faulty lines (there are two).',
    code: code`
      function nextPage(db, cursor, limit) {
        return db.prepare(
          "SELECT id, slug, published_at FROM posts WHERE status = 'published' " +
          'AND published_at < ? ' +
          'ORDER BY published_at DESC LIMIT ?'
        ).all(cursor.at, limit);
      }`,
    bugLines: [4, 5],
    hints: ['Both the condition and the sort need a tiebreaker.'],
    explanation: 'Line 4 skips every post with the cursor\'s exact timestamp, and line 5 leaves ties in an undefined order. Use `published_at < ? OR (published_at = ? AND id < ?)` and `ORDER BY published_at DESC, id DESC`.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-orphan-promoted', title: 'Answers to removed spam',
    prompt: 'An approved reply to a comment that was marked as spam shows up as a top-level comment. Click the faulty line.',
    code: code`
      for (const r of rows) {
        if (r.parent_id === null || !nodes.has(r.parent_id)) roots.push(nodes.get(r.id));
        else nodes.get(r.parent_id).replies.push(nodes.get(r.id));
      }`,
    bugLines: [2],
    hints: ['What should happen to a reply whose parent is not visible?'],
    explanation: 'Line 2 promotes replies with a hidden parent to the top level. For the public thread they should be dropped: push to `roots` only when `parent_id` is null, and attach only when the parent is in `nodes`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-bulk-commit', title: 'Half a bulk action',
    prompt: 'A moderator approves five comments; one id was already rejected. The result says `ok: false`, but the other four are approved anyway. Click the faulty line.',
    code: code`
      db.exec('BEGIN');
      for (const id of ids) {
        if (stmt.run(d.to, id, ...d.from).changes === 0) failed.push(id);
      }
      db.exec('COMMIT');
      return failed.length ? { ok: false, failed } : { ok: true, count: ids.length };`,
    bugLines: [5],
    hints: ['What should happen to the transaction when something failed?'],
    explanation: 'Line 5 commits unconditionally. It should roll back when `failed` is not empty, for example `db.exec(failed.length ? "ROLLBACK" : "COMMIT")`.',
    skills: ['debugging', 'sql-transactions'],
  }),
  spotEx({
    slug: 'spot-sitemap', title: 'A sitemap that leaks and breaks',
    prompt: 'The sitemap lists draft posts, and a post whose slug was imported as `q&a` makes the whole XML invalid. Click the faulty lines (there are two).',
    code: code`
      function sitemapUrls(base, posts) {
        const urls = [absoluteUrl(base, '/')];
        for (const p of posts) urls.push(absoluteUrl(base, '/posts/' + p.slug));
        return urls.map((u) => '<url><loc>' + u + '</loc></url>').join('');
      }`,
    bugLines: [3, 4],
    hints: ['One line decides which posts appear; another decides how text enters the XML.'],
    explanation: 'Line 3 adds every post, drafts included; it should skip posts whose status is not `published`. Line 4 puts the URL into XML unescaped; it should use `escapeXml(u)`.',
    skills: ['debugging', 'injection-defense'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the concepts

Matching problems show two columns. Pair each item on the left with the one on the right that fits. They train the links between names and meanings: which action leads where, which SQL feature solves which problem, which role may do what.

### How to work through one

1. Read the whole right column first so you know the options.
2. Start with the pairs you are sure of; each one you place narrows the rest.
3. For the leftovers, ask what would break if you swapped two answers. The pairing that survives that test is usually right.

### Worked example

Left: \`reject\`, \`unpublish\`. Right: "back to draft from review", "back to draft from published".

Both actions end in \`draft\`, so the target status cannot tell them apart. The **source** status does: \`reject\` only works on a post in review, and \`unpublish\` only on a published one. Matching on the full meaning, not one shared word, gives the right pairs.

### Common mistakes

- Matching on a shared word instead of the meaning.
- Placing guesses early, which hides the pairs you actually know.
- Forgetting that every right-hand item is used exactly once.
`, [
  matchEx({
    slug: 'match-workflow', title: 'Workflow actions',
    prompt: 'Match each workflow action with the status it leads to.',
    pairs: [
      ['`submit`', 'in_review'],
      ['`schedule`', 'scheduled'],
      ['`publish`', 'published'],
      ['`archive`', 'archived'],
      ['`restore`', 'draft'],
    ],
    hints: ['Only one action here leads back to draft.'],
    explanation: 'Each action has one target status in the transition table. `restore` brings an archived post back as a draft, so it must be reviewed or published again before readers see it.',
    skills: ['reducers'],
  }),
  matchEx({
    slug: 'match-renderer', title: 'What the renderer does',
    prompt: 'Match each piece of markdown with what the renderer outputs for it.',
    pairs: [
      ['`<script>` in a paragraph', 'Escaped so it shows as text'],
      ['`[x](javascript:alert(1))`', 'Only the label x is kept'],
      ['`**bold**` inside a code span', 'Left exactly as typed'],
      ['`## Setup` inside a fenced block', 'Kept as code, not a heading'],
      ['`[docs](https://x.dev)`', 'A link with rel nofollow noopener'],
    ],
    hints: ['Code spans and fences are literal; links depend on the URL allowlist.'],
    explanation: 'User HTML is always escaped, unsafe link targets are dropped, code is shown literally, and external links get `rel="nofollow noopener"`.',
    skills: ['injection-defense'],
  }),
  matchEx({
    slug: 'match-sql-tools', title: 'SQL for each job',
    prompt: 'Match each SQL technique with the job it does in the CMS.',
    pairs: [
      ['`GROUP BY p.id HAVING COUNT(DISTINCT t.id) = ?`', 'Posts that carry every requested tag'],
      ['`WITH RECURSIVE` over `parent_id`', 'How deep a comment sits in its thread'],
      ["`LIKE ? ESCAPE '!'`", 'Literal search for text such as 100%'],
      ['`published_at < ? OR (published_at = ? AND id < ?)`', 'The next page after a cursor'],
      ['`ON DELETE CASCADE`', 'Removing tag links along with their post'],
    ],
    hints: ['Look for the keyword that names the job: HAVING, RECURSIVE, ESCAPE, CASCADE.'],
    explanation: 'Each technique solves one recurring CMS problem: relational division for tag filters, recursion for threads, escaping for literal search, keyset conditions for paging, and cascades for clean deletes.',
    skills: ['sql-aggregation'],
  }),
  matchEx({
    slug: 'match-roles-feeds', title: 'Roles and feed formats',
    prompt: 'Match each item with what it is allowed or used for.',
    pairs: [
      ['author', 'Edits own drafts and submits them'],
      ['editor', 'Publishes any post and moderates comments'],
      ['admin', 'Changes other users\' roles'],
      ['`toUTCString()`', 'RSS pubDate'],
      ['`toISOString().slice(0, 10)`', 'Sitemap lastmod'],
    ],
    hints: ['Only one role manages users; only one date format has no time part.'],
    explanation: 'Each role adds to the one below it, and only admins manage roles. RSS dates use the RFC 822 style from `toUTCString`, while sitemaps want a plain `YYYY-MM-DD` date.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Study a solution step by step

A worked example walks through a complete task from this project, one step at a time. Before each step is revealed you predict what it will show. Predicting first turns reading into practice: you find out right away whether your mental model of the system matches what the code actually does.

### How to get the most out of them

1. Read the goal and the starting state carefully. Write down the values that matter (status, published_at, the escaped string, the row counts).
2. At each checkpoint, commit to an answer before revealing the next step.
3. When you miss one, find the exact rule you forgot (a guard, an escape, a tiebreak) before moving on.

### Worked example

Goal: Ada submits her draft, and Cleo (an editor) rejects it. Starting state: \`status = 'draft'\`.

- After \`submit\`: \`status = 'in_review'\`. Prediction check: can Ada still edit it? No. Authors may only edit drafts.
- After \`reject\`: \`status = 'draft'\` again, and Ada can edit. \`published_at\` is still \`NULL\`, because the post never went live.

The first point is the one people miss, and finding that out at a checkpoint is cheaper than finding it in a bug report.

### Common mistakes

- Revealing the next step before committing to a prediction.
- Tracking only the status when a step also changes \`published_at\` or \`publish_at\`.
- Skipping the final step, which shows the finished code or the final state.
`, [
  stepsEx({
    slug: 'worked-post-lifecycle', title: 'One post, start to finish',
    prompt: 'Follow one post through the workflow. Times are in ms. Start: `status = "draft"`, `publish_at = NULL`, `published_at = NULL`.',
    steps: [
      { text: 'At t=10 Ada submits the post; at t=20 Cleo schedules it with `publishAt = 500`.',
        question: 'What are `status` and `publish_at` now?', options: ['scheduled, 500', 'published, 500', 'scheduled, NULL'], answer: 0 },
      { text: 'The post is `scheduled` with `publish_at = 500`, which the table check requires. The scheduler runs late, at t=530, and calls `publishDue(db, 530)`.',
        question: 'What is `published_at` after the scheduler runs?', options: ['500, the scheduled time', '530, when the job ran', 'NULL'], answer: 0 },
      { text: '`published_at = COALESCE(published_at, publish_at)` uses the scheduled time, 500, and `publish_at` is cleared. At t=900 an editor unpublishes it, and at t=950 publishes it again.',
        question: 'What is `published_at` after the republish?', options: ['Still 500', '950', '900'], answer: 0 },
      { text: 'The guarded publish uses `COALESCE(published_at, now)`, so the first publication time survives. Final state: `status = "published"`, `publish_at = NULL`, `published_at = 500`, `updated_at = 950`. The archive still lists the post under its original date.' },
    ],
    hints: ['Keep track of both time columns at each step.'],
    explanation: 'Each action changes a different column: scheduling sets `publish_at`, the scheduler turns it into `published_at`, and later republishing leaves `published_at` alone. Tracing the columns end to end checks your model of the workflow.',
    skills: ['sql-transactions'],
  }),
  stepsEx({
    slug: 'worked-render-comment', title: 'Rendering a hostile comment',
    prompt: 'Render this comment body with `renderInline`: `Nice **post** <script>x</script> [me](javascript:alert(1))`.',
    steps: [
      { text: 'There are no backticks, so the whole text is one prose piece. First it is escaped.',
        question: 'What does `<script>x</script>` become?', options: ['`&lt;script&gt;x&lt;/script&gt;`', '`<script>x</script>`', 'It is removed'], answer: 0 },
      { text: 'The tags are now harmless text. Next, links: the pattern finds `[me](javascript:alert(1)`. The URL stops at the first `)` and starts with `javascript:`.',
        question: 'What does the link turn into?', options: ['Just the label `me` (plus the leftover `)`)', 'A working link', 'An empty string, since the link is dropped entirely'], answer: 0 },
      { text: '`safeUrl` rejects `javascript:`, so only the label is kept, followed by the stray `)` that was not part of the match. Finally emphasis runs.',
        question: 'What does `**post**` become?', options: ['`<strong>post</strong>`', '`<em>post</em>`', '`**post**`'], answer: 0 },
      { text: 'Final output:\n\n```html\nNice <strong>post</strong> &lt;script&gt;x&lt;/script&gt; me)\n```\n\nThe only real tag is the `<strong>` the renderer added itself.' },
    ],
    hints: ['Escape, then links, then emphasis.'],
    explanation: 'Escaping first neutralizes the script tag, the URL allowlist neutralizes the link, and only the renderer\'s own markup survives. Odd leftovers like the stray `)` are harmless text.',
    skills: ['injection-defense'],
  }),
  stepsEx({
    slug: 'worked-all-tags', title: 'Posts tagged sql and joins',
    prompt: 'Published posts and tags: P1 `sql, beginner`; P2 `sql, joins`; P3 `node`; P5 `sql, node, joins`. (P4 is a draft tagged `sql, joins`.) Find posts with both `sql` and `joins`.',
    steps: [
      { text: 'Join posts to links to tags, keep `status = "published"` and `t.name IN ("sql", "joins")`.',
        question: 'Which (post, tag) rows survive the WHERE clause?', options: ['P1-sql, P2-sql, P2-joins, P5-sql, P5-joins', 'P2-sql, P2-joins, P4-sql, P4-joins, P5-sql, P5-joins', 'All links of P1, P2 and P5'], answer: 0 },
      { text: 'The draft P4 is filtered out, and so are the tags `beginner` and `node`. Now `GROUP BY p.id` and count distinct tags.',
        question: 'What are the counts?', options: ['P1: 1, P2: 2, P5: 2', 'P1: 2, P2: 2, P5: 3', 'P2: 2, P5: 2'], answer: 0 },
      { text: '`HAVING COUNT(DISTINCT t.id) = 2` keeps only posts that matched both tags. Then sort by `published_at` descending.',
        question: 'Which posts are returned?', options: ['P2 and P5', 'P1, P2 and P5', 'Only P5'], answer: 0 },
      { text: 'P2 and P5 carry both tags (P5 also has `node`, which does not matter because it was filtered out before grouping). Every name and the count 2 were bound as parameters.' },
    ],
    hints: ['Filter rows first, then count per post.'],
    explanation: 'Filtering to the wanted tags and requiring a full count per group is the standard way to ask "has all of these" in SQL. Extra tags on a post never hurt, and drafts never leak in.',
    skills: ['sql-aggregation'],
  }),
  stepsEx({
    slug: 'worked-perform-action', title: 'Who may publish?',
    prompt: 'Ada (id 1, author) wrote post 7, a draft. Follow `performAction` for each request.',
    steps: [
      { text: 'Ben (id 2, author) sends `publish` for post 7. The user and post exist, and `publish` is a supported action.',
        question: 'What is the result?', options: ['forbidden', 'invalid_transition', 'published'], answer: 0 },
      { text: 'Authors may only `submit` their own posts, so Ben gets `forbidden`, before the state machine is consulted. Next, Ada sends `submit`.',
        question: 'What is the result?', options: ['{ ok: true, status: "in_review" }', 'forbidden', 'invalid_transition'], answer: 0 },
      { text: 'Ada owns the post and `submit` is allowed from draft. Then Dev (admin) sends `archive` for post 7, which is now in review.',
        question: 'What is the result?', options: ['invalid_transition', 'forbidden', '{ ok: true, status: "archived" }'], answer: 0 },
      { text: 'Admins may run any action, but `archive` is only legal from `published`, so the guarded `UPDATE` changes nothing: `invalid_transition`. Permission and legality are separate checks, and both must pass.' },
    ],
    hints: ['Check permission first, then the transition table.'],
    explanation: 'The layered checks answer separate questions in a fixed order. A role can make an action permitted without making it legal from the current status.',
    skills: ['authorization'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
