import { lesson, quiz, variants } from '../_lib.mjs';
import { queryEx, BLOG_SEED, BLOG_MD } from './_sql.mjs';
import { outputLeftJoinCount } from './outputs.mjs';

export default lesson(
  'joins',
  'INNER and LEFT JOIN',
  `
## Stitching tables back together

Normalized data lives in separate tables; JOIN reunites it per query:

\`\`\`sql
SELECT p.title, u.name AS author
FROM posts p
JOIN users u ON u.id = p.user_id   -- INNER JOIN (JOIN alone means INNER)
ORDER BY p.id;
\`\`\`

Walking through it: for each row of \`posts\`, the database finds the \`users\` rows where the ON condition holds and emits one combined row per match. \`p\` and \`u\` are **table aliases** — near-mandatory once two tables might share column names. The ON clause is the join rule; it is almost always \`child.foreign_key = parent.id\`.

**INNER JOIN drops non-matches.** A user with no posts simply never appears. When you need "all users, with their posts *if any*", use LEFT JOIN:

\`\`\`sql
SELECT u.name, p.title
FROM users u
LEFT JOIN posts p ON p.user_id = u.id;
\`\`\`

Every row of the **left** table survives; where no post matches, the post columns come back NULL. Two classic moves fall out of this:

- *Find the childless:* \`LEFT JOIN ... WHERE p.id IS NULL\` → users with zero posts.
- *Count including zero:* \`LEFT JOIN\` + \`GROUP BY u.id\` + \`COUNT(p.id)\` — counting the child's column counts 0 for NULL-only groups, while \`COUNT(*)\` would wrongly say 1.

### Common mistakes

- Filtering the right table in WHERE after a LEFT JOIN (\`WHERE p.published = 1\`) — that turns it back into an INNER JOIN, because NULL rows fail the test. Put the condition **in the ON clause** to keep left rows.
- \`COUNT(*)\` with LEFT JOIN when you mean \`COUNT(child.id)\`.
- Forgetting the ON clause — you get the full cross product.
`,
  [
    quiz({
      slug: 'quiz-inner-vs-left',
      prompt:
        'A user has written no posts. What happens to them in `users JOIN posts ON posts.user_id = users.id` vs `users LEFT JOIN posts ON ...`?',
      options: [
        'INNER drops the user; LEFT keeps them once, with NULL post columns',
        'Both drop the user',
        'Both keep the user with NULL post columns',
        'INNER keeps them; LEFT drops them',
      ],
      answer: 0,
      explanation:
        'INNER JOIN emits rows only for matches, so a postless user vanishes. LEFT JOIN guarantees every left-table row appears at least once, padding the missing right side with NULLs — which is exactly what makes "users with zero posts" findable.',
    }),
    quiz({
      slug: 'quiz-on-clause',
      prompt: 'What does the ON clause in a JOIN do?',
      options: [
        'It says which left row pairs with which right row, usually FK = PK',
        'It filters the final result after joining, just like WHERE does, but runs earlier',
        'It picks which columns appear in the output',
        'It defines the sort order of the joined rows',
      ],
      answer: 0,
      explanation:
        'ON is the matching rule evaluated during the join itself. Without it (or with ON 1=1) every left row pairs with every right row — the cross product. Output columns are chosen by SELECT, filtering by WHERE, ordering by ORDER BY.',
    }),
    quiz({
      slug: 'quiz-left-join-where-trap',
      prompt:
        'After `users u LEFT JOIN posts p ON p.user_id = u.id`, you add `WHERE p.published = 1`. What happens to users with no posts?',
      options: [
        'They disappear: p.published is NULL, which fails the WHERE',
        'They stay, with NULL post columns, because a LEFT JOIN always keeps the left rows',
        'They stay, treated as published',
        'The query becomes a syntax error',
      ],
      answer: 0,
      explanation:
        "For postless users the joined row has p.published = NULL, and `NULL = 1` is not true, so WHERE discards them. To keep every user while only pairing published posts, move the test into the join rule: `ON p.user_id = u.id AND p.published = 1`.",
    }),
    outputLeftJoinCount,
    ...variants(
      [
        {
          slug: 'inner-join-basic',
          title: 'Posts with their authors',
          task: 'Export `query` returning every post\'s `title` and its author\'s name as `author` (INNER JOIN posts→users), ordered by post `id`.',
          sql: 'SELECT posts.title, users.name AS author FROM posts JOIN users ON users.id = posts.user_id ORDER BY posts.id',
          nudge: "Each post row needs its author's name, which lives in users.",
          hint: 'JOIN users ON users.id = posts.user_id, select from both tables.',
          why: 'Each post row is paired with the single user row whose id matches its user_id, so you get 4 rows — one per post — each carrying a column from each table. Linus, having no posts, appears nowhere.',
        },
        {
          slug: 'join-aliases',
          title: 'Table aliases',
          task: 'Export `query` returning each post\'s `id`, `title`, and author name as `author`, using table aliases `p` for posts and `u` for users, ordered by `p.id`.',
          sql: 'SELECT p.id, p.title, u.name AS author FROM posts p JOIN users u ON u.id = p.user_id ORDER BY p.id',
          hint: 'FROM posts p JOIN users u ON u.id = p.user_id.',
          hint2: "SELECT p.id, p.title, u.name AS author FROM posts p JOIN users u ON u.id = p.user_id ORDER BY p.id",
          why: 'Aliases (`posts p`) are declared in FROM and used everywhere else. They disambiguate — both tables have an `id` — and keep multi-join queries readable. Qualify every column in a join; future-you will thank you.',
        },
        {
          slug: 'join-filter-published',
          title: 'Join + row filter',
          task: 'Export `query` returning `title` and author name as `author` for **published** posts only (`published = 1`), ordered by post `id`.',
          sql: 'SELECT p.title, u.name AS author FROM posts p JOIN users u ON u.id = p.user_id WHERE p.published = 1 ORDER BY p.id',
          hint: 'WHERE works on the joined rows — filter p.published there.',
          hint2: "... WHERE p.published = 1 ORDER BY p.id",
          why: "WHERE sees the combined row, so it can filter on either table's columns. Grace's draft 'Hello World' is excluded. With an INNER join, WHERE vs ON placement doesn't change the result — that distinction only bites with LEFT JOIN.",
        },
        {
          slug: 'join-where-author',
          title: 'Filter on the joined table',
          task: "Export `query` returning the `title` of every post written by `'Ada'` (filter on the users table), ordered by post `id`.",
          sql: "SELECT p.title FROM posts p JOIN users u ON u.id = p.user_id WHERE u.name = 'Ada' ORDER BY p.id",
          nudge: "The author's name is in users, so join before filtering on it.",
          hint: "Join as usual, then WHERE u.name = 'Ada'.",
          why: 'The join gives every post its author\'s columns; filtering on u.name then keeps Ada\'s two posts. This is how you query by a related entity\'s attribute instead of a raw foreign key you may not have.',
        },
        {
          slug: 'left-join-all-users',
          title: 'All users, posts if any',
          task: 'Export `query` returning `u.name` and `p.title` for **every user**, LEFT JOINing their posts (users without posts appear once with a NULL title). Order by `u.id`, then `p.id`.',
          sql: 'SELECT u.name, p.title FROM users u LEFT JOIN posts p ON p.user_id = u.id ORDER BY u.id, p.id',
          nudge: "Every user appears, even one without posts; such a user gets a NULL title.",
          hint: 'LEFT JOIN posts p ON p.user_id = u.id — users is the left table.',
          why: 'Ada and Grace each appear twice (two posts each); Linus appears once with title NULL because LEFT JOIN manufactures a NULL-padded row rather than dropping him. Which table is "left" is just whichever you name first.',
        },
        {
          slug: 'users-without-posts',
          title: 'Find the childless',
          task: 'Export `query` returning the `name` of users who have written **no posts at all**.',
          sql: 'SELECT u.name FROM users u LEFT JOIN posts p ON p.user_id = u.id WHERE p.id IS NULL',
          hint: 'LEFT JOIN, then keep only rows where the post side is NULL.',
          hint2: "SELECT u.name FROM users u LEFT JOIN posts p ON p.user_id = u.id WHERE p.id IS NULL",
          why: "The LEFT JOIN pads Linus's row with NULL post columns; `WHERE p.id IS NULL` keeps exactly those padded rows. This anti-join idiom answers every 'customers with no orders / users who never logged in' question.",
        },
        {
          slug: 'posts-per-user',
          title: 'Count posts per user (including zero)',
          task: 'Export `query` returning every user\'s `name` with `post_count` — how many posts they wrote, **including 0 for users with none** — ordered by `u.id`. (Careful: `COUNT(*)` vs `COUNT(p.id)`.)',
          sql: 'SELECT u.name, COUNT(p.id) AS post_count FROM users u LEFT JOIN posts p ON p.user_id = u.id GROUP BY u.id ORDER BY u.id',
          nudge: "A user without posts must show 0, so the join has to keep users that match nothing.",
          hint: 'LEFT JOIN + GROUP BY u.id + COUNT(p.id) — count the child column, not *.',
          why: "Linus's group contains one NULL-padded row. COUNT(p.id) skips NULLs and correctly reports 0; COUNT(*) would count the padded row and report 1 — the classic off-by-one of LEFT JOIN aggregation.",
        },
        {
          slug: 'three-table-join',
          title: 'Three tables',
          task: 'Export `query` returning each comment\'s `body`, its commenter\'s name as `commenter`, and the `title` of the post it is on — joining comments to users and posts — ordered by comment `id`.',
          sql: 'SELECT c.body, u.name AS commenter, p.title FROM comments c JOIN users u ON u.id = c.user_id JOIN posts p ON p.id = c.post_id ORDER BY c.id',
          nudge: "A comment points to both its author (user_id) and its post (post_id).",
          hint: 'Chain two JOINs off comments: one to users, one to posts.',
          why: 'Joins chain: comments → users resolves the commenter, comments → posts resolves the post, and each output row carries columns from all three tables. Five comments in, five fully-described rows out.',
        },
        {
          slug: 'comments-per-post',
          title: 'Comment counts per post',
          task: 'Export `query` returning every post\'s `title` with `comment_count` (including 0 for uncommented posts), ordered by post `id`.',
          sql: 'SELECT p.title, COUNT(c.id) AS comment_count FROM posts p LEFT JOIN comments c ON c.post_id = p.id GROUP BY p.id ORDER BY p.id',
          hint: 'Same shape as posts-per-user: LEFT JOIN + GROUP BY + COUNT(child.id).',
          hint2: "SELECT p.title, COUNT(c.id) AS comment_count FROM posts p LEFT JOIN comments c ON c.post_id = p.id GROUP BY p.id ORDER BY p.id",
          why: "The LEFT JOIN + COUNT(child.id) pattern again, one level down the hierarchy: 'Intro to SQL' has 3, 'Hello World' has 0. Learn the shape once, apply it to any parent/child pair.",
        },
        {
          slug: 'self-commenters',
          title: 'Authors commenting on their own post',
          task: 'Export `query` returning the `body` of comments whose commenter is **the author of the post being commented on**, ordered by comment `id`.',
          sql: 'SELECT c.body FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.user_id = p.user_id ORDER BY c.id',
          hint: 'Join comments to their post, then compare the two user_id columns.',
          hint2: "... JOIN posts p ON p.id = c.post_id WHERE c.user_id = p.user_id ORDER BY c.id",
          why: "After the join, each row holds both the commenter's id (c.user_id) and the post author's id (p.user_id) — comparing columns from the two joined tables finds the overlap. Only 'Thanks all' (Ada replying on her own post) qualifies.",
        },
        {
          slug: 'commenters-of-post-1',
          title: 'Distinct commenters of a post',
          task: 'Export `query` returning the **distinct** names of users who commented on post 1, ordered alphabetically by `name`.',
          sql: 'SELECT DISTINCT u.name FROM comments c JOIN users u ON u.id = c.user_id WHERE c.post_id = 1 ORDER BY u.name',
          nudge: "One person may have commented twice, but appears once in the answer.",
          hint: 'Join comments→users, filter post_id = 1, DISTINCT the names.',
          why: 'DISTINCT collapses repeat commenters into one row each (all three users commented on post 1, once each, so here it is defensive). Joins multiply rows; DISTINCT is often the cleanup when you only care about identity.',
        },
        {
          slug: 'comments-written-per-user',
          title: 'Comments written per user',
          task: 'Export `query` returning every user\'s `name` with `n` — how many comments **they wrote** (0 included) — ordered by `u.id`.',
          sql: 'SELECT u.name, COUNT(c.id) AS n FROM users u LEFT JOIN comments c ON c.user_id = u.id GROUP BY u.id ORDER BY u.id',
          hint: 'LEFT JOIN comments ON c.user_id = u.id (the commenter column).',
          why: 'Same LEFT JOIN counting shape, but joined through comments.user_id (who wrote it) rather than post ownership: Ada 2, Grace 1, Linus 2. Which foreign key you join through *is* the question you are asking.',
        },
        {
          slug: 'published-per-user-on-clause',
          title: 'Condition in the ON clause',
          task: 'Export `query` returning every user\'s `name` with `published_count` — how many **published** posts they have (0 included, so Linus must still appear) — ordered by `u.id`. Hint: the `published = 1` test cannot go in WHERE.',
          sql: 'SELECT u.name, COUNT(p.id) AS published_count FROM users u LEFT JOIN posts p ON p.user_id = u.id AND p.published = 1 GROUP BY u.id ORDER BY u.id',
          nudge: "A condition in WHERE would drop users with no published posts; keep them by filtering inside the join.",
          hint: 'Put the extra condition inside ON: LEFT JOIN posts p ON p.user_id = u.id AND p.published = 1.',
          why: "In WHERE, `p.published = 1` would delete the NULL-padded rows and drop Linus entirely. Inside ON, it only restricts *which posts pair up* — unmatched users still get their padded row and a 0 count (Ada 2, Grace 1, Linus 0). ON filters the match; WHERE filters the result.",
        },
        {
          slug: 'drafts-with-author',
          title: 'Unpublished drafts',
          task: 'Export `query` returning the `title` and author name as `author` of every **unpublished** post (`published = 0`), ordered by post `id`.',
          sql: 'SELECT p.title, u.name AS author FROM posts p JOIN users u ON u.id = p.user_id WHERE p.published = 0 ORDER BY p.id',
          hint: 'Inner join plus WHERE published = 0.',
          why: "A straightforward inner join with a filter — only Grace's 'Hello World' draft matches. The admin 'pending drafts' screen is this query plus a template.",
        },
        {
          slug: 'prolific-authors',
          title: 'Authors with 2+ posts',
          task: 'Export `query` returning the `name` and `post_count` of users who have written **at least 2 posts**, ordered by `name`.',
          sql: 'SELECT u.name, COUNT(p.id) AS post_count FROM users u JOIN posts p ON p.user_id = u.id GROUP BY u.id HAVING COUNT(p.id) >= 2 ORDER BY u.name',
          hint: 'Join, group by user, HAVING on the count.',
          hint2: "... GROUP BY u.id HAVING COUNT(p.id) >= 2 ORDER BY u.name",
          why: 'Joins, grouping and HAVING compose: the join makes user+post rows, GROUP BY folds them per user, HAVING keeps qualifying groups. An INNER join suffices because a 0-post user could never pass the >= 2 bar anyway.',
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${BLOG_MD}`,
          seed: BLOG_SEED,
          sql: p.sql,
          difficulty: 2,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    queryEx({
      slug: 'param-posts-by-author',
      title: 'Parameterized author lookup',
      prompt: `Export \`query\` returning the \`title\` of every post whose author's name equals a \`?\` parameter, ordered by post \`id\`. Tests run it with \`["Ada"]\` and \`["Grace"]\`.\n\n${BLOG_MD}`,
      seed: BLOG_SEED,
      sql: 'SELECT p.title FROM posts p JOIN users u ON u.id = p.user_id WHERE u.name = ? ORDER BY p.id',
      paramSets: [['Ada'], ['Grace']],
      difficulty: 2,
      hints: ['Join first, then parameterize the WHERE on the joined column.', "SELECT p.title FROM posts p JOIN users u ON u.id = p.user_id WHERE u.name = ? ORDER BY p.id"],
      explanation:
        'Placeholders work identically across joins — the parameter binds into the WHERE over the combined rows. The route handler for /authors/:name/posts is this one query.',
    }),
    queryEx({
      slug: 'challenge-most-commented',
      title: 'Challenge: most-commented post',
      prompt: `Export \`query\` returning exactly one row: the post with the most comments, as \`title\` and \`comment_count\`. Break ties by lower post \`id\` first (add \`p.id ASC\` as a secondary sort).\n\n${BLOG_MD}`,
      seed: BLOG_SEED,
      sql: 'SELECT p.title, COUNT(c.id) AS comment_count FROM posts p LEFT JOIN comments c ON c.post_id = p.id GROUP BY p.id ORDER BY comment_count DESC, p.id ASC LIMIT 1',
      difficulty: 3,
      hints: [
        'Count comments per post (LEFT JOIN + GROUP BY), then sort by the count and LIMIT 1.',
        'The tie-break goes in the same ORDER BY: comment_count DESC, p.id ASC.',
      ],
      explanation:
        "Everything in the module in one query: LEFT JOIN so zero-comment posts still compete, COUNT(c.id) per group, ORDER BY the aggregate descending with a deterministic tie-break, LIMIT 1 for the winner — 'Intro to SQL' with 3 comments. This is the exact shape of every 'top post / trending item' endpoint.",
    }),
  ]
);
