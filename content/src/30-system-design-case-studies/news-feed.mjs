import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref } from './_cs.mjs';

const M = 'news-feed';

// Shared comparator text, restated in prompts: newest first, ties by larger id first.
const ORDER = 'sorted newest first: `ts` descending, ties broken by `id` descending';

// ---------- Lesson 1: fan-out on write vs read ----------

const fanout = lesson(
  'fanout',
  'Fan-out on write vs fan-out on read',
  `
## What you already know

- **Arrays & Objects**: grouping records and building lookup objects, which is how follow graphs and timelines are stored here.
- **Data Structures & Algorithms**: the merge step of "Challenge: merge sort". Merging k sorted timelines is that same two-pointer merge, generalized.
- **API Design & Data Contracts** and **Full-Stack CRUD Patterns**: list endpoints, "Keyset on a timestamp with a tie-breaker" and "Encode & decode cursors". The feed is the hardest list endpoint you will build.
- **Events, Queues & Real-Time Apps**: job queues. Fan-out work runs in background workers, not inside the request that creates the post.

## The system

A user follows other users and opens a **home timeline**: recent posts from everyone they follow, newest first.

**Functional:** post, follow/unfollow, read the timeline page by page.
**Non-functional:** timeline reads must be fast (they are the most frequent request); a new post may take a few seconds to appear (eventual consistency is acceptable); some accounts have tens of millions of followers.

### Two strategies

- **Fan-out on write (push):** when Ana posts, copy the post id into the timeline of each of her followers. Reading is then a single lookup. Writing costs one insert per follower.
- **Fan-out on read (pull):** store posts only in the author's list. When Ben opens his timeline, fetch the recent posts of everyone he follows and **merge** them. Writing is cheap; reading costs one fetch per followee plus a merge.

### Estimate

10 million posts a day with 200 followers on average is 2 billion timeline inserts per day, about **23,000 per second** on average. That is fine spread across workers. But one celebrity post with 30 million followers is 30 million inserts at once, and the last follower sees it minutes later. That asymmetry leads to the **hybrid** design in lesson 2.

### Worked example: merging two timelines

\`\`\`js
const newer = (a, b) => a.ts !== b.ts ? a.ts > b.ts : a.id > b.id; // ts desc, then id desc
function mergeTwo(a, b) {
  const out = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) out.push(newer(a[i], b[j]) ? a[i++] : b[j++]);
  return out.concat(a.slice(i), b.slice(j));
}
\`\`\`

Line by line: both inputs are already sorted newest first, so the newest remaining post is always at the front of one of them. We take it and advance that pointer. When one list runs out, the rest of the other is appended unchanged. It is the merge-sort merge with the comparison reversed and a **tie-breaker** on id, so posts with equal timestamps always come out in the same order.

### Common mistakes

- Doing fan-out inside the HTTP request that creates the post. Enqueue it.
- Merging with \`concat\` + \`sort\` on huge lists: correct but wasteful when every input is already sorted and you only need the first page.
- Sorting by timestamp alone, so equal timestamps reorder between pages.
- Storing full post bodies in every timeline instead of ids (memory multiplies by follower count).
`,
  [
    quiz({
      slug: 'quiz-celebrity-cost',
      prompt: 'With pure fan-out on write, an account with 30 million followers publishes one post. What does that cost?',
      options: [
        '30 million timeline inserts for a single post, and followers see it with a long delay',
        'One insert, because the post is stored once',
        '30 million reads every time any follower opens the app',
        'Nothing extra; fan-out cost is independent of follower count, so the post lands instantly',
      ],
      answer: 0,
      hints: ['Push copies the post into every follower\'s timeline.'],
      skills: ['system-design', 'capacity-estimation'],
      explanation:
        'Push cost is proportional to follower count. For normal accounts that is a few hundred inserts; for celebrities it is tens of millions, which floods the workers and delays delivery. Pulling celebrity posts at read time avoids that spike.',
    }),
    quiz({
      slug: 'quiz-fanout-qps',
      prompt: 'Users create 10 million posts per day, and the average author has 200 followers. Roughly how many timeline inserts per second does fan-out on write need on average? (A day is about 86,400 seconds.)',
      options: ['About 23,000 per second', 'About 116 per second', 'About 2 billion per second', 'About 2,300 per second'],
      answer: 0,
      hints: ['10M x 200 = 2 billion per day.'],
      skills: ['capacity-estimation'],
      explanation:
        '2,000,000,000 / 86,400 is about 23,000 inserts per second on average, with peaks perhaps 2-3x higher. That is a sizable but ordinary queue workload; the danger is the uneven distribution caused by celebrity accounts.',
    }),
    quiz({
      slug: 'quiz-when-pull',
      prompt: 'Which situation favors fan-out on read (pull) over fan-out on write (push)?',
      options: [
        'An author with millions of followers, most of whom rarely open the app',
        'A user who follows 300 accounts and opens the app about 20 times every day',
        'A system where timeline reads must be a single key lookup',
        'Accounts with fewer than 100 followers',
      ],
      answer: 0,
      hints: ['Push spends work on every follower, even inactive ones.'],
      skills: ['system-design'],
      explanation:
        'Pushing a post to millions of inactive followers wastes work that may never be read. Pulling computes the merge only when someone actually reads. For active readers following normal accounts, push gives fast reads at modest write cost.',
    }),
    outputEx({
      slug: 'output-push-trace',
      code: code`
        const followers = { ana: ['ben', 'cy'], ben: ['cy'] };
        const timelines = { ben: [], cy: [] };
        let inserts = 0;
        function post(author, id) {
          for (const f of followers[author] ?? []) { timelines[f].unshift(id); inserts++; }
        }
        post('ana', 1); post('ben', 2); post('ana', 3);
        console.log('ben', timelines.ben.join(','), '| cy', timelines.cy.join(','), '| inserts', inserts);
      `,
      hints: ['Each post is copied to each follower; unshift puts it first.'],
      explanation:
        'ana\'s posts go to ben and cy (2 inserts each), and ben\'s post goes to cy (1 insert): 5 inserts in total. ben\'s timeline is 3,1 and cy\'s is 3,2,1. Reads are now trivial, but the write cost grew with the follower count.',
    }),
    fnEx({
      slug: 'fanout-cost',
      title: 'Fan-out write cost',
      prompt: code`
        Export \`fanoutCost({ postsPerDay, avgFollowers })\` returning \`{ insertsPerDay, insertsPerSecond }\` where \`insertsPerDay = postsPerDay * avgFollowers\` and \`insertsPerSecond = Math.round(insertsPerDay / 86400)\`.
      `,
      fn: 'fanoutCost',
      cases: [
        { args: [{ postsPerDay: 10000000, avgFollowers: 200 }], expect: { insertsPerDay: 2000000000, insertsPerSecond: 23148 } },
        { args: [{ postsPerDay: 86400, avgFollowers: 1 }], expect: { insertsPerDay: 86400, insertsPerSecond: 1 } },
        { args: [{ postsPerDay: 1, avgFollowers: 30000000 }], expect: { insertsPerDay: 30000000, insertsPerSecond: 347 } },
      ],
      starter: 'export function fanoutCost({ postsPerDay, avgFollowers }) {\n  // your code here\n}\n',
      solution: code`
        export function fanoutCost({ postsPerDay, avgFollowers }) {
          const insertsPerDay = postsPerDay * avgFollowers;
          return { insertsPerDay, insertsPerSecond: Math.round(insertsPerDay / 86400) };
        }
      `,
      hints: ['Multiply, then divide by the seconds in a day.'],
      skills: ['capacity-estimation'],
      explanation:
        'The third case is the trap: averaged over a day, one celebrity post looks like a modest 347 inserts per second, but all 30 million inserts are demanded at the moment of posting. Averages hide bursts, so estimate peaks separately.',
    }),
    codeEx({
      slug: 'push-feed',
      title: 'Fan-out on write',
      prompt: code`
        Export \`createPushFeed()\` with:
        - \`follow(follower, author)\` (following twice has no extra effect);
        - \`post({ id, author, ts })\`: copy the post into the timeline of each current follower of \`author\`, and return how many timelines it was inserted into;
        - \`timeline(user, limit)\`: up to \`limit\` posts from the user's timeline, ${ORDER}. Unknown users get \`[]\`.
      `,
      starter: 'export function createPushFeed() {\n  // your code here\n}\n',
      solution: code`
        const newer = (a, b) => b.ts - a.ts || b.id - a.id;

        export function createPushFeed() {
          const followers = new Map();
          const timelines = new Map();
          return {
            follow(follower, author) {
              if (!followers.has(author)) followers.set(author, new Set());
              followers.get(author).add(follower);
            },
            post(p) {
              const fs = followers.get(p.author) ?? new Set();
              for (const f of fs) {
                if (!timelines.has(f)) timelines.set(f, []);
                timelines.get(f).push(p);
              }
              return fs.size;
            },
            timeline(user, limit) {
              return [...(timelines.get(user) ?? [])].sort(newer).slice(0, limit);
            },
          };
        }
      `,
      tests: [
        t('fans out to followers', "assert.equal(typeof mod.createPushFeed, 'function', 'export createPushFeed'); const f = mod.createPushFeed(); f.follow('ben', 'ana'); f.follow('cy', 'ana'); f.follow('cy', 'ana'); f.follow('cy', 'ben'); assert.equal(f.post({ id: 1, author: 'ana', ts: 10 }), 2); assert.equal(f.post({ id: 2, author: 'ben', ts: 20 }), 1); assert.equal(f.post({ id: 3, author: 'dee', ts: 30 }), 0); assert.deepStrictEqual(f.timeline('cy', 10).map((p) => p.id), [2, 1]); assert.deepStrictEqual(f.timeline('ben', 10).map((p) => p.id), [1]); assert.deepStrictEqual(f.timeline('nobody', 5), []);"),
        t('order and limit with ties', "const f = mod.createPushFeed(); f.follow('u', 'a'); f.post({ id: 5, author: 'a', ts: 100 }); f.post({ id: 9, author: 'a', ts: 100 }); f.post({ id: 7, author: 'a', ts: 300 }); f.post({ id: 1, author: 'a', ts: 50 }); assert.deepStrictEqual(f.timeline('u', 3).map((p) => p.id), [7, 9, 5]);"),
      ],
      hints: ['Map author -> Set of followers; Map user -> array of posts.', 'Sort by ts descending, then id descending.'],
      skills: ['system-design', 'data-transformation'],
      explanation:
        'Reads are now a slice of a precomputed list, which is why push is popular for read-heavy feeds. The return value makes the write cost visible: it equals the follower count. Real systems store only post ids in timelines and cap each timeline at a few hundred entries.',
    }),
    fnEx({
      slug: 'pull-timeline',
      title: 'Fan-out on read',
      prompt: code`
        Export \`pullTimeline(followees, postsByAuthor, limit)\`. \`postsByAuthor\` is an object \`{ [author]: [posts] }\` where each list is already ${ORDER}. Merge the lists of the followed authors (missing authors have no posts) and return the first \`limit\` posts, ${ORDER}.
      `,
      fn: 'pullTimeline',
      cases: [
        {
          args: [['ana', 'ben'], { ana: [{ id: 3, ts: 30 }, { id: 1, ts: 10 }], ben: [{ id: 2, ts: 20 }], cy: [{ id: 4, ts: 40 }] }, 10],
          expect: [{ id: 3, ts: 30 }, { id: 2, ts: 20 }, { id: 1, ts: 10 }],
        },
        { args: [['ana', 'ghost'], { ana: [{ id: 3, ts: 30 }, { id: 1, ts: 10 }] }, 1], expect: [{ id: 3, ts: 30 }] },
        { args: [['a', 'b'], { a: [{ id: 1, ts: 5 }], b: [{ id: 2, ts: 5 }] }, 5], expect: [{ id: 2, ts: 5 }, { id: 1, ts: 5 }] },
        { args: [[], {}, 5], expect: [] },
      ],
      starter: 'export function pullTimeline(followees, postsByAuthor, limit) {\n  // your code here\n}\n',
      solution: code`
        export function pullTimeline(followees, postsByAuthor, limit) {
          return followees
            .flatMap((a) => postsByAuthor[a] ?? [])
            .sort((x, y) => y.ts - x.ts || y.id - x.id)
            .slice(0, limit);
        }
      `,
      hints: ['Collect the followed authors\' posts, then sort with the tie-breaker.', 'Missing authors contribute an empty list.'],
      skills: ['system-design', 'data-transformation'],
      explanation:
        'Pull does the work at read time: one fetch per followee and a merge. Writes are a single insert into the author\'s list. Following 1,000 accounts means 1,000 fetches per read, which is why pull alone is rarely used for active users.',
    }),
    fnEx({
      slug: 'merge-two',
      title: 'Merge two sorted timelines',
      prompt: code`
        Export \`mergeTwo(a, b)\`. Both arrays of \`{ id, ts }\` are ${ORDER}. Return one merged array in the same order using the two-pointer merge from "Challenge: merge sort" (Data Structures & Algorithms), reversed for newest first. Do not mutate the inputs.
      `,
      fn: 'mergeTwo',
      cases: [
        { args: [[{ id: 5, ts: 50 }, { id: 1, ts: 10 }], [{ id: 4, ts: 40 }, { id: 2, ts: 20 }]], expect: [{ id: 5, ts: 50 }, { id: 4, ts: 40 }, { id: 2, ts: 20 }, { id: 1, ts: 10 }] },
        { args: [[], [{ id: 1, ts: 1 }]], expect: [{ id: 1, ts: 1 }] },
        { args: [[{ id: 3, ts: 7 }], [{ id: 8, ts: 7 }]], expect: [{ id: 8, ts: 7 }, { id: 3, ts: 7 }] },
        { args: [[{ id: 9, ts: 90 }, { id: 8, ts: 80 }], []], expect: [{ id: 9, ts: 90 }, { id: 8, ts: 80 }] },
      ],
      starter: 'export function mergeTwo(a, b) {\n  // your code here\n}\n',
      solution: code`
        export function mergeTwo(a, b) {
          const newer = (x, y) => (x.ts !== y.ts ? x.ts > y.ts : x.id > y.id);
          const out = [];
          let i = 0;
          let j = 0;
          while (i < a.length && j < b.length) out.push(newer(a[i], b[j]) ? a[i++] : b[j++]);
          return out.concat(a.slice(i), b.slice(j));
        }
      `,
      hints: ['Compare the fronts, take the newer, advance that pointer.', 'Append whatever is left over at the end.'],
      skills: ['data-transformation'],
      explanation:
        'Because both inputs are sorted, the merge is linear and can stop early once a page is full. The id tie-breaker keeps the order total, which keyset pagination relies on later.',
    }),
    fnEx({
      slug: 'merge-k',
      title: 'Merge k timelines, one page only',
      prompt: code`
        Export \`mergeK(lists, limit)\`: each list is ${ORDER}. Return the first \`limit\` posts of the merged order.
        Keep one index per list and repeatedly take the newest front post, stopping as soon as you have \`limit\` posts (do not merge everything).
      `,
      fn: 'mergeK',
      cases: [
        {
          args: [[[{ id: 9, ts: 90 }, { id: 3, ts: 30 }], [{ id: 8, ts: 80 }, { id: 2, ts: 20 }], [{ id: 7, ts: 70 }]], 4],
          expect: [{ id: 9, ts: 90 }, { id: 8, ts: 80 }, { id: 7, ts: 70 }, { id: 3, ts: 30 }],
        },
        { args: [[[], [{ id: 1, ts: 1 }], []], 10], expect: [{ id: 1, ts: 1 }] },
        { args: [[[{ id: 1, ts: 5 }], [{ id: 4, ts: 5 }], [{ id: 2, ts: 5 }]], 2], expect: [{ id: 4, ts: 5 }, { id: 2, ts: 5 }] },
        { args: [[], 3], expect: [] },
      ],
      starter: 'export function mergeK(lists, limit) {\n  // your code here\n}\n',
      solution: code`
        export function mergeK(lists, limit) {
          const idx = lists.map(() => 0);
          const out = [];
          while (out.length < limit) {
            let best = -1;
            for (let k = 0; k < lists.length; k++) {
              const p = lists[k][idx[k]];
              if (!p) continue;
              const b = best < 0 ? null : lists[best][idx[best]];
              if (!b || p.ts > b.ts || (p.ts === b.ts && p.id > b.id)) best = k;
            }
            if (best < 0) break;
            out.push(lists[best][idx[best]++]);
          }
          return out;
        }
      `,
      hints: ['Keep an array of positions, one per list.', 'Each round, scan the fronts for the newest post; stop when none are left or the page is full.'],
      skills: ['data-transformation', 'system-design'],
      explanation:
        'Scanning k fronts per output item costs O(limit x k). With a heap (Data Structures & Algorithms) it is O(limit x log k), which matters when a user follows thousands of accounts. Either way you only touch as many posts as one page needs.',
    }),
    fnEx({
      slug: 'split-followees',
      title: 'Push or pull per author',
      prompt: code`
        Export \`splitFollowees(followees, followerCounts, threshold)\`. Authors with \`followerCounts[author] >= threshold\` are "celebrities" whose posts are pulled at read time; everyone else is pushed. Missing counts mean 0.
        Return \`{ push, pull }\`, each keeping the order of \`followees\`.
      `,
      fn: 'splitFollowees',
      cases: [
        { args: [['ana', 'star', 'ben', 'mega'], { ana: 120, star: 2000000, ben: 15, mega: 50000000 }, 1000000], expect: { push: ['ana', 'ben'], pull: ['star', 'mega'] } },
        { args: [['x'], {}, 10], expect: { push: ['x'], pull: [] } },
        { args: [['edge'], { edge: 10 }, 10], expect: { push: [], pull: ['edge'] } },
      ],
      starter: 'export function splitFollowees(followees, followerCounts, threshold) {\n  // your code here\n}\n',
      solution: code`
        export function splitFollowees(followees, followerCounts, threshold) {
          const push = [];
          const pull = [];
          for (const a of followees) ((followerCounts[a] ?? 0) >= threshold ? pull : push).push(a);
          return { push, pull };
        }
      `,
      hints: ['One loop, two output arrays.', 'Use ?? 0 for missing counts.'],
      skills: ['system-design'],
      explanation:
        'This is the decision at the heart of the hybrid feed: a user follows only a handful of celebrities, so pulling them at read time costs a few extra fetches, while it saves tens of millions of pushes per celebrity post.',
    }),
    fnEx({
      slug: 'insert-capped',
      title: 'Insert into a capped timeline',
      prompt: code`
        Timeline caches keep only the newest few hundred entries. Export \`insertCapped(timeline, post, maxLen)\`: return a **new** array with \`post\` inserted in position (${ORDER}), truncated to \`maxLen\`. If a post with the same \`id\` is already present, return a copy unchanged (fan-out workers may retry).
      `,
      fn: 'insertCapped',
      cases: [
        { args: [[{ id: 5, ts: 50 }, { id: 1, ts: 10 }], { id: 3, ts: 30 }, 5], expect: [{ id: 5, ts: 50 }, { id: 3, ts: 30 }, { id: 1, ts: 10 }] },
        { args: [[{ id: 5, ts: 50 }, { id: 4, ts: 40 }], { id: 6, ts: 60 }, 2], expect: [{ id: 6, ts: 60 }, { id: 5, ts: 50 }] },
        { args: [[{ id: 5, ts: 50 }, { id: 4, ts: 40 }], { id: 1, ts: 1 }, 2], expect: [{ id: 5, ts: 50 }, { id: 4, ts: 40 }] },
        { args: [[{ id: 5, ts: 50 }], { id: 5, ts: 50 }, 3], expect: [{ id: 5, ts: 50 }] },
      ],
      starter: 'export function insertCapped(timeline, post, maxLen) {\n  // your code here\n}\n',
      solution: code`
        export function insertCapped(timeline, post, maxLen) {
          if (timeline.some((p) => p.id === post.id)) return [...timeline];
          return [...timeline, post].sort((a, b) => b.ts - a.ts || b.id - a.id).slice(0, maxLen);
        }
      `,
      hints: ['Check for a duplicate id first.', 'Copy, add, sort, slice.'],
      skills: ['immutability', 'idempotency'],
      explanation:
        'Fan-out runs in queue workers with at-least-once delivery (Events, Queues & Real-Time Apps), so the same insert can arrive twice. Deduping by id makes the insert idempotent. The cap bounds memory: an old post that falls off the end can still be fetched by pulling if a user scrolls that far.',
    }),
  ],
);

// ---------- Lesson 2: hybrid feed and cursor pagination ----------

const hybrid = lesson(
  'hybrid-pagination',
  'The hybrid feed and cursor pagination',
  `
## What you already know

- **Lesson 1**: push timelines, pull merges, and the follower-count threshold.
- **API Design & Data Contracts**: "Encode & decode cursors", "Keyset on a timestamp with a tie-breaker" and "Challenge: the cursor endpoint". The feed reuses exactly that keyset idea.
- **Full-Stack CRUD Patterns**: list endpoints that return \`{ items, nextCursor }\`.
- **Node.js Core**: \`Buffer\` and base64 encoding.

## Hybrid: push for most, pull for celebrities

Push every author **except** those above a follower threshold. At read time, merge the user's pushed timeline with the recent posts of the few celebrities they follow. A typical user follows a handful of celebrities, so the read pays a few extra fetches, and celebrity posts no longer cause write storms.

## Why offset pagination breaks on a feed

With \`?offset=20&limit=20\`, if 3 new posts arrive while you read page 1, page 2 starts 3 posts earlier and you see 3 duplicates. A **cursor** says "continue after this exact post" instead: \`(ts, id)\` of the last item you saw. The next page is everything strictly older:

\`\`\`js
function pageAfter(items, cursor, limit) {           // items newest first
  const older = cursor
    ? items.filter((p) => p.ts < cursor.ts || (p.ts === cursor.ts && p.id < cursor.id))
    : items;
  const page = older.slice(0, limit);
  const last = page[page.length - 1];
  return { items: page, next: older.length > limit ? { ts: last.ts, id: last.id } : null };
}
\`\`\`

Line by line: without a cursor we start at the top. With one, we keep posts that sort strictly after the cursor in our order (older timestamp, or the same timestamp and a smaller id; this is the tie-breaker that makes the order total). We take one page; if more items remain, the last item on the page becomes the next cursor. New posts arriving at the top cannot shift this window.

On the wire the cursor is **opaque**: base64url of \`ts:id\`, so clients pass it back without parsing it, and you can change its contents later.

> The feed store here is an in-memory simulation; in production timelines live in Redis lists and posts in a database, but the merge and cursor logic is the same.

### Common mistakes

- A cursor on \`ts\` alone: posts with the same timestamp get skipped or repeated.
- Trusting a decoded cursor without validating it.
- Returning a next cursor when there are no more items, so clients make an extra empty request.
- Forgetting to dedupe when a post can arrive by both push and pull.
`,
  [
    quiz({
      slug: 'quiz-offset-duplicates',
      prompt: 'A client reads page 1 of a feed with `offset=0&limit=20`. Five new posts arrive, then it requests `offset=20&limit=20`. What does it see?',
      options: [
        'The last 5 posts of page 1 again, because every older post shifted down by 5',
        'Exactly the next 20 posts with nothing repeated, because offsets stay stable over time',
        'The 5 new posts',
        'An error',
      ],
      answer: 0,
      hints: ['Offsets count from the newest post, which just changed.'],
      skills: ['pagination'],
      explanation:
        'Offsets are positions relative to the current top. New posts push everything down, so positions 20-24 now hold posts the client already saw. A keyset cursor anchored on the last post seen is immune to inserts at the top.',
    }),
    quiz({
      slug: 'quiz-hybrid-read',
      prompt: 'In a hybrid feed, a user follows 400 normal accounts and 3 celebrities. What does reading their first page involve?',
      options: [
        'Read their pushed timeline plus recent posts from 3 celebrity lists, then merge',
        'Fetch 403 author lists and merge them',
        'Read only the pushed timeline; celebrity posts are skipped for this user entirely',
        'Ask each celebrity\'s followers for a copy',
      ],
      answer: 0,
      hints: ['Normal accounts were already pushed.'],
      skills: ['system-design'],
      explanation:
        'Posts from the 400 normal accounts are already in the pushed timeline. Only the 3 celebrities need pulling at read time, so the merge has 4 inputs instead of 403. That is the whole point of the hybrid.',
    }),
    outputEx({
      slug: 'output-cursor',
      code: code`
        const encode = (p) => Buffer.from(p.ts + ':' + p.id).toString('base64url');
        const decode = (c) => { const [ts, id] = Buffer.from(c, 'base64url').toString().split(':'); return { ts: Number(ts), id: Number(id) }; };
        const c = encode({ ts: 5, id: 1 });
        console.log(c, JSON.stringify(decode(c)));
      `,
      hints: ['"5:1" in base64 is NTox.'],
      explanation:
        'The cursor is just "5:1" encoded as base64url, which prints as NTox. Decoding reverses it. Base64 is not encryption: clients can read it, so the server must still validate decoded values.',
    }),
    fnEx({
      slug: 'encode-cursor',
      title: 'Encode an opaque cursor',
      prompt: code`
        Export \`encodeCursor({ ts, id })\`: the base64url encoding of the string \`ts + ':' + id\` (use \`Buffer.from(...).toString('base64url')\`).
      `,
      fn: 'encodeCursor',
      cases: [
        { args: [{ ts: 5, id: 1 }], expect: 'NTox' },
        { args: [{ ts: 1700000000000, id: 42 }], expect: 'MTcwMDAwMDAwMDAwMDo0Mg' },
        { args: [{ ts: 0, id: 0 }], expect: 'MDow' },
      ],
      starter: 'export function encodeCursor({ ts, id }) {\n  // your code here\n}\n',
      solution: code`
        export function encodeCursor({ ts, id }) {
          return Buffer.from(ts + ':' + id).toString('base64url');
        }
      `,
      hints: ['base64url avoids + and / so the cursor is safe in a query string.'],
      skills: ['pagination'],
      explanation:
        'An opaque token decouples clients from the cursor\'s contents. If you later add a shard id or switch to a ranking score, old clients keep working because they never parsed it.',
    }),
    fnEx({
      slug: 'decode-cursor',
      title: 'Decode and validate a cursor',
      prompt: code`
        Export \`decodeCursor(cursor)\`: decode base64url, and if the text matches \`digits:digits\` exactly return \`{ ts, id }\` as numbers; otherwise return \`null\`. (Cursors come from clients and must be treated as untrusted input.)
      `,
      fn: 'decodeCursor',
      cases: [
        { args: ['NTox'], expect: { ts: 5, id: 1 } },
        { args: ['MTcwMDAwMDAwMDAwMDo0Mg'], expect: { ts: 1700000000000, id: 42 } },
        { args: ['YWJj'], expect: null },
        { args: ['MTI6eA'], expect: null },
        { args: ['OTk'], expect: null },
        { args: [''], expect: null },
      ],
      starter: 'export function decodeCursor(cursor) {\n  // your code here\n}\n',
      solution: code`
        export function decodeCursor(cursor) {
          const text = Buffer.from(String(cursor), 'base64url').toString('utf8');
          const m = /^(\\d+):(\\d+)$/.exec(text);
          return m ? { ts: Number(m[1]), id: Number(m[2]) } : null;
        }
      `,
      hints: ['Buffer.from(c, "base64url").toString() decodes.', 'An anchored regex rejects anything that is not two numbers.'],
      skills: ['pagination', 'crud-validation'],
      explanation:
        'Malformed cursors should become a 400 (or a first page), never a crash or a query with NaN in it. Validating the decoded shape is the same defensive habit as validating request bodies in Building APIs.',
    }),
    fnEx({
      slug: 'page-after',
      title: 'Keyset page over a feed',
      prompt: code`
        Export \`pageAfter(items, cursor, limit)\`. \`items\` is ${ORDER}; \`cursor\` is \`null\` (first page) or \`{ ts, id }\`.
        Keep items strictly after the cursor (\`ts < cursor.ts\`, or equal \`ts\` and \`id < cursor.id\`), take \`limit\`, and return \`{ items, next }\` where \`next\` is \`{ ts, id }\` of the last returned item if more items remain, else \`null\`.
      `,
      fn: 'pageAfter',
      cases: [
        {
          args: [[{ id: 6, ts: 60 }, { id: 5, ts: 50 }, { id: 4, ts: 50 }, { id: 3, ts: 30 }, { id: 2, ts: 20 }], null, 2],
          expect: { items: [{ id: 6, ts: 60 }, { id: 5, ts: 50 }], next: { ts: 50, id: 5 } },
        },
        {
          args: [[{ id: 6, ts: 60 }, { id: 5, ts: 50 }, { id: 4, ts: 50 }, { id: 3, ts: 30 }, { id: 2, ts: 20 }], { ts: 50, id: 5 }, 2],
          expect: { items: [{ id: 4, ts: 50 }, { id: 3, ts: 30 }], next: { ts: 30, id: 3 } },
        },
        {
          args: [[{ id: 6, ts: 60 }, { id: 5, ts: 50 }, { id: 4, ts: 50 }, { id: 3, ts: 30 }, { id: 2, ts: 20 }], { ts: 30, id: 3 }, 2],
          expect: { items: [{ id: 2, ts: 20 }], next: null },
        },
        { args: [[{ id: 1, ts: 1 }, { id: 0, ts: 0 }], null, 2], expect: { items: [{ id: 1, ts: 1 }, { id: 0, ts: 0 }], next: null } },
      ],
      starter: 'export function pageAfter(items, cursor, limit) {\n  // your code here\n}\n',
      solution: code`
        export function pageAfter(items, cursor, limit) {
          const older = cursor ? items.filter((p) => p.ts < cursor.ts || (p.ts === cursor.ts && p.id < cursor.id)) : items;
          const page = older.slice(0, limit);
          const last = page[page.length - 1];
          return { items: page, next: older.length > limit ? { ts: last.ts, id: last.id } : null };
        }
      `,
      hints: ['Filter by the cursor, slice a page, then decide whether a next cursor exists.', 'Equal timestamps need the id comparison.'],
      skills: ['pagination'],
      explanation:
        'The second case is the important one: two posts share ts 50, and the cursor (50, 5) correctly continues with post 4 instead of skipping or repeating it. "More items remain" is computed from the filtered list, so the last page has next: null.',
    }),
    codeEx({
      slug: 'hybrid-feed',
      title: 'Push for most, pull for celebrities',
      prompt: code`
        Export \`createHybridFeed({ threshold })\` with:
        - \`follow(follower, author)\` (idempotent);
        - \`post({ id, author, ts })\`: always store the post in the author's own list. If the author has **fewer** than \`threshold\` followers right now, also push it into each follower's timeline. Return the number of pushes;
        - \`timeline(user, limit)\`: merge the user's pushed timeline with the own-lists of followed authors who **currently** have at least \`threshold\` followers. Drop duplicate ids (keep one), and return the first \`limit\`, ${ORDER}.
      `,
      starter: 'export function createHybridFeed({ threshold }) {\n  // your code here\n}\n',
      solution: code`
        export function createHybridFeed({ threshold }) {
          const followers = new Map();
          const following = new Map();
          const own = new Map();
          const pushed = new Map();
          const list = (m, k) => {
            if (!m.has(k)) m.set(k, []);
            return m.get(k);
          };
          const set = (m, k) => {
            if (!m.has(k)) m.set(k, new Set());
            return m.get(k);
          };
          const isCeleb = (a) => (followers.get(a)?.size ?? 0) >= threshold;
          return {
            follow(f, a) {
              set(followers, a).add(f);
              set(following, f).add(a);
            },
            post(p) {
              list(own, p.author).push(p);
              if (isCeleb(p.author)) return 0;
              const fs = followers.get(p.author) ?? new Set();
              for (const f of fs) list(pushed, f).push(p);
              return fs.size;
            },
            timeline(user, limit) {
              const all = [...(pushed.get(user) ?? [])];
              for (const a of following.get(user) ?? []) if (isCeleb(a)) all.push(...(own.get(a) ?? []));
              const seen = new Set();
              return all
                .sort((x, y) => y.ts - x.ts || y.id - x.id)
                .filter((p) => (seen.has(p.id) ? false : seen.add(p.id)))
                .slice(0, limit);
            },
          };
        }
      `,
      tests: [
        t('celebrities are pulled, others pushed', "assert.equal(typeof mod.createHybridFeed, 'function', 'export createHybridFeed'); const f = mod.createHybridFeed({ threshold: 2 }); f.follow('u1', 'star'); f.follow('u2', 'star'); f.follow('u1', 'ana'); assert.equal(f.post({ id: 1, author: 'star', ts: 10 }), 0, 'star has 2 followers: no push'); assert.equal(f.post({ id: 2, author: 'ana', ts: 20 }), 1); assert.equal(f.post({ id: 3, author: 'star', ts: 30 }), 0); assert.deepStrictEqual(f.timeline('u1', 10).map((p) => p.id), [3, 2, 1]); assert.deepStrictEqual(f.timeline('u2', 10).map((p) => p.id), [3, 1]); assert.deepStrictEqual(f.timeline('u2', 1).map((p) => p.id), [3]);"),
        t('an author who becomes a celebrity is not duplicated', "const f = mod.createHybridFeed({ threshold: 2 }); f.follow('u1', 'rising'); assert.equal(f.post({ id: 1, author: 'rising', ts: 10 }), 1, 'pushed while small'); f.follow('u2', 'rising'); assert.equal(f.post({ id: 2, author: 'rising', ts: 20 }), 0); assert.deepStrictEqual(f.timeline('u1', 10).map((p) => p.id), [2, 1], 'post 1 arrives by push and by pull but appears once'); f.follow('u1', 'rising'); assert.equal(f.post({ id: 3, author: 'rising', ts: 30 }), 0, 'follow is idempotent');"),
        t("ties broken by id, newest first, limit applied", "const f = mod.createHybridFeed({ threshold: 5 }); f.follow('u', 'a'); f.follow('u', 'b'); assert.equal(f.post({ id: 1, author: 'a', ts: 5 }), 1); f.post({ id: 3, author: 'b', ts: 5 }); f.post({ id: 2, author: 'a', ts: 7 }); f.post({ id: 4, author: 'a', ts: 1 }); assert.deepStrictEqual(f.timeline('u', 3).map((p) => p.id), [2, 3, 1]); assert.deepStrictEqual(f.timeline('nobody', 3), []); assert.deepStrictEqual(f.timeline('u', 1)[0], { id: 2, author: 'a', ts: 7 });"),
      ],
      hints: [
        'Keep followers (author -> Set), following (user -> Set), own lists and pushed timelines.',
        'At read time, add the own-lists of followed authors who are celebrities now, sort, then drop repeated ids.',
      ],
      skills: ['system-design', 'scalability'],
      explanation:
        'Storing every post in the author\'s list costs one write and makes the pull side possible. Pushing only for small authors bounds the write cost per post at the threshold. Deduping by id handles authors who crossed the threshold, whose early posts exist in both places.',
    }),
    fnEx({
      slug: 'rank-posts',
      title: 'Ranked instead of chronological',
      prompt: code`
        Many feeds rank rather than sort by time. Export \`rankPosts(posts, now, weights)\` where posts are \`{ id, ts, likes, comments }\` (ms) and \`weights\` is \`{ like, comment, decayPerHour }\`.
        \`score = likes * like + comments * comment - ((now - ts) / 3600000) * decayPerHour\`. Return the ids sorted by score descending, ties by id ascending.
      `,
      fn: 'rankPosts',
      cases: [
        {
          args: [[{ id: 1, ts: 0, likes: 10, comments: 0 }, { id: 2, ts: 3600000, likes: 2, comments: 3 }, { id: 3, ts: 7200000, likes: 0, comments: 0 }], 7200000, { like: 1, comment: 2, decayPerHour: 3 }],
          expect: [2, 1, 3],
        },
        { args: [[{ id: 5, ts: 0, likes: 1, comments: 0 }, { id: 4, ts: 0, likes: 1, comments: 0 }], 0, { like: 1, comment: 1, decayPerHour: 1 }], expect: [4, 5] },
        { args: [[], 0, { like: 1, comment: 1, decayPerHour: 1 }], expect: [] },
      ],
      starter: 'export function rankPosts(posts, now, weights) {\n  // your code here\n}\n',
      solution: code`
        export function rankPosts(posts, now, { like, comment, decayPerHour }) {
          const score = (p) => p.likes * like + p.comments * comment - ((now - p.ts) / 3600000) * decayPerHour;
          return [...posts].sort((a, b) => score(b) - score(a) || a.id - b.id).map((p) => p.id);
        }
      `,
      hints: ['Write a score function, then sort a copy.', 'Post 1: 10 - 2*3 = 4. Post 2: 2 + 6 - 3 = 5.'],
      skills: ['data-transformation'],
      explanation:
        'Ranking changes pagination: scores change as posts age, so a keyset cursor on score is unstable. Real ranked feeds compute a ranked snapshot per session and page through that snapshot, which is one reason cursors are kept opaque.',
    }),
    fnEx({
      slug: 'dedupe-feed',
      title: 'Dedupe merged items',
      prompt: code`
        Export \`dedupeById(items)\`: return the items with repeated \`id\`s removed, keeping the **first** occurrence and the original order.
      `,
      fn: 'dedupeById',
      cases: [
        { args: [[{ id: 3, src: 'push' }, { id: 2, src: 'push' }, { id: 3, src: 'pull' }, { id: 1, src: 'pull' }]], expect: [{ id: 3, src: 'push' }, { id: 2, src: 'push' }, { id: 1, src: 'pull' }] },
        { args: [[]], expect: [] },
        { args: [[{ id: 'a' }, { id: 'a' }, { id: 'a' }]], expect: [{ id: 'a' }] },
      ],
      starter: 'export function dedupeById(items) {\n  // your code here\n}\n',
      solution: code`
        export function dedupeById(items) {
          const seen = new Set();
          return items.filter((x) => {
            if (seen.has(x.id)) return false;
            seen.add(x.id);
            return true;
          });
        }
      `,
      hints: ['A Set of ids you have already kept.', "Use items.filter: keep an item only when its id is not in the Set yet, and add the id as you keep it, so later copies are dropped."],
      skills: ['data-transformation', 'idempotency'],
      explanation:
        'Whenever data reaches a reader through two paths (push and pull, a retry and the original, a repost and the post), dedupe by a stable id. Keeping the first occurrence preserves the merged order.',
    }),
    codeEx({
      slug: 'feed-challenge',
      title: 'Challenge: hybrid feed service with cursors',
      difficulty: 3,
      prompt: code`
        Export \`createFeedService({ threshold, pageSize })\` with:
        - \`follow(f, a)\` (idempotent). If \`a\` is **not** a celebrity (fewer than \`threshold\` followers after this follow), copy \`a\`'s existing posts into \`f\`'s pushed timeline (backfill).
        - \`unfollow(f, a)\`: remove the follow and remove \`a\`'s posts from \`f\`'s pushed timeline.
        - \`post({ id, author, ts })\`: store in the author's own list; push to current followers only if the author has fewer than \`threshold\` followers.
        - \`page(user, cursor)\`: \`cursor\` is \`null\` or an opaque string from a previous page. Merge the pushed timeline with the own-lists of followed authors who currently have \`>= threshold\` followers, dedupe by id, order ${ORDER}, keep posts strictly after the cursor, and return \`{ items, nextCursor }\` with at most \`pageSize\` items. \`nextCursor\` is base64url of \`ts + ':' + id\` of the last item when more remain, else \`null\`. An invalid cursor throws \`Error('bad cursor')\`.
      `,
      starter: 'export function createFeedService({ threshold, pageSize }) {\n  // your code here\n}\n',
      solution: code`
        export function createFeedService({ threshold, pageSize }) {
          const followers = new Map();
          const following = new Map();
          const own = new Map();
          const pushed = new Map();
          const get = (m, k, make) => {
            if (!m.has(k)) m.set(k, make());
            return m.get(k);
          };
          const isCeleb = (a) => (followers.get(a)?.size ?? 0) >= threshold;
          const encode = (p) => Buffer.from(p.ts + ':' + p.id).toString('base64url');
          const decode = (c) => {
            const m = /^(\\d+):(\\d+)$/.exec(Buffer.from(String(c), 'base64url').toString('utf8'));
            if (!m) throw new Error('bad cursor');
            return { ts: Number(m[1]), id: Number(m[2]) };
          };

          return {
            follow(f, a) {
              const fs = get(followers, a, () => new Set());
              if (fs.has(f)) return;
              fs.add(f);
              get(following, f, () => new Set()).add(a);
              if (!isCeleb(a)) {
                const tl = get(pushed, f, () => []);
                for (const p of own.get(a) ?? []) if (!tl.some((x) => x.id === p.id)) tl.push(p);
              }
            },
            unfollow(f, a) {
              followers.get(a)?.delete(f);
              following.get(f)?.delete(a);
              if (pushed.has(f)) pushed.set(f, pushed.get(f).filter((p) => p.author !== a));
            },
            post(p) {
              get(own, p.author, () => []).push(p);
              if (isCeleb(p.author)) return;
              for (const f of followers.get(p.author) ?? []) get(pushed, f, () => []).push(p);
            },
            page(user, cursor) {
              const c = cursor === null || cursor === undefined ? null : decode(cursor);
              const all = [...(pushed.get(user) ?? [])];
              for (const a of following.get(user) ?? []) if (isCeleb(a)) all.push(...(own.get(a) ?? []));
              const seen = new Set();
              const merged = all
                .sort((x, y) => y.ts - x.ts || y.id - x.id)
                .filter((p) => (seen.has(p.id) ? false : seen.add(p.id)))
                .filter((p) => !c || p.ts < c.ts || (p.ts === c.ts && p.id < c.id));
              const items = merged.slice(0, pageSize);
              return { items, nextCursor: merged.length > pageSize ? encode(items[items.length - 1]) : null };
            },
          };
        }
      `,
      tests: [
        t('pages through a hybrid feed', "assert.equal(typeof mod.createFeedService, 'function', 'export createFeedService'); const s = mod.createFeedService({ threshold: 2, pageSize: 2 }); s.follow('u', 'ana'); s.follow('u', 'star'); s.follow('v', 'star'); s.post({ id: 1, author: 'ana', ts: 10 }); s.post({ id: 2, author: 'star', ts: 20 }); s.post({ id: 3, author: 'ana', ts: 30 }); s.post({ id: 4, author: 'star', ts: 30 }); s.post({ id: 5, author: 'ana', ts: 50 }); const p1 = s.page('u', null); assert.deepStrictEqual(p1.items.map((p) => p.id), [5, 4]); assert.equal(typeof p1.nextCursor, 'string'); assert.equal(Buffer.from(p1.nextCursor, 'base64url').toString(), '30:4'); const p2 = s.page('u', p1.nextCursor); assert.deepStrictEqual(p2.items.map((p) => p.id), [3, 2]); const p3 = s.page('u', p2.nextCursor); assert.deepStrictEqual(p3, { items: [{ id: 1, author: 'ana', ts: 10 }], nextCursor: null }); assert.deepStrictEqual(s.page('v', null).items.map((p) => p.id), [4, 2]);"),
        t('new posts do not shift later pages', "const s = mod.createFeedService({ threshold: 100, pageSize: 2 }); s.follow('u', 'a'); for (let i = 1; i <= 5; i++) s.post({ id: i, author: 'a', ts: i * 10 }); const p1 = s.page('u', null); s.post({ id: 6, author: 'a', ts: 60 }); s.post({ id: 7, author: 'a', ts: 70 }); assert.deepStrictEqual(s.page('u', p1.nextCursor).items.map((p) => p.id), [3, 2]);"),
        t('backfill on follow, cleanup on unfollow', "const s = mod.createFeedService({ threshold: 5, pageSize: 10 }); s.post({ id: 1, author: 'a', ts: 10 }); s.post({ id: 2, author: 'b', ts: 20 }); s.follow('u', 'a'); s.follow('u', 'a'); s.follow('u', 'b'); assert.deepStrictEqual(s.page('u', null).items.map((p) => p.id), [2, 1]); s.unfollow('u', 'a'); s.post({ id: 3, author: 'a', ts: 30 }); assert.deepStrictEqual(s.page('u', null).items.map((p) => p.id), [2]);"),
        t('celebrity crossing the threshold is not duplicated; bad cursor', "const s = mod.createFeedService({ threshold: 2, pageSize: 10 }); s.follow('u', 'r'); s.post({ id: 1, author: 'r', ts: 10 }); s.follow('w', 'r'); s.post({ id: 2, author: 'r', ts: 20 }); assert.deepStrictEqual(s.page('u', null).items.map((p) => p.id), [2, 1]); assert.deepStrictEqual(s.page('w', null).items.map((p) => p.id), [2, 1], 'celebrity posts are pulled, so w sees older ones too'); assert.throws(() => s.page('u', 'YWJj'), /bad cursor/);"),
      ],
      hints: [
        'Start from the hybrid feed exercise and add unfollow, backfill and paging.',
        'Build the full merged, deduped list first, then apply the cursor filter and slice.',
        'Encode the cursor from the last item only when more items remain.',
      ],
      skills: ['system-design', 'pagination'],
      explanation:
        'The service integrates the module: push for small authors, pull for celebrities, a deduped merge, and keyset cursors that stay stable while new posts arrive. Backfill on follow and cleanup on unfollow are the parts teams most often forget; they keep the pushed timeline consistent with the follow graph.',
    }),
    fnEx({
      slug: 'paginate-merged',
      title: 'Merge k lists and page with a cursor',
      reviewOf: ref(M, 'hybrid-pagination', 'feed-challenge'),
      prompt: code`
        A search results page merges sorted lists from several shards. Export \`paginateMerged(lists, cursor, limit)\`: each list is ${ORDER}. \`cursor\` is \`null\` or \`{ ts, id }\`.
        Merge all lists, drop duplicate ids (keep the first in merged order), keep items strictly after the cursor, and return \`{ items, next }\` with at most \`limit\` items; \`next\` is \`{ ts, id }\` of the last item if more remain, else \`null\`.
      `,
      fn: 'paginateMerged',
      cases: [
        {
          args: [[[{ id: 9, ts: 90 }, { id: 3, ts: 30 }], [{ id: 8, ts: 80 }, { id: 3, ts: 30 }], [{ id: 7, ts: 70 }]], null, 3],
          expect: { items: [{ id: 9, ts: 90 }, { id: 8, ts: 80 }, { id: 7, ts: 70 }], next: { ts: 70, id: 7 } },
        },
        {
          args: [[[{ id: 9, ts: 90 }, { id: 3, ts: 30 }], [{ id: 8, ts: 80 }, { id: 3, ts: 30 }], [{ id: 7, ts: 70 }]], { ts: 70, id: 7 }, 3],
          expect: { items: [{ id: 3, ts: 30 }], next: null },
        },
        { args: [[[{ id: 2, ts: 5 }], [{ id: 1, ts: 5 }]], { ts: 5, id: 2 }, 1], expect: { items: [{ id: 1, ts: 5 }], next: null } },
        { args: [[], null, 2], expect: { items: [], next: null } },
      ],
      starter: 'export function paginateMerged(lists, cursor, limit) {\n  // your code here\n}\n',
      solution: code`
        export function paginateMerged(lists, cursor, limit) {
          const seen = new Set();
          const merged = lists
            .flat()
            .sort((a, b) => b.ts - a.ts || b.id - a.id)
            .filter((p) => (seen.has(p.id) ? false : seen.add(p.id)))
            .filter((p) => !cursor || p.ts < cursor.ts || (p.ts === cursor.ts && p.id < cursor.id));
          const items = merged.slice(0, limit);
          const last = items[items.length - 1];
          return { items, next: merged.length > limit ? { ts: last.ts, id: last.id } : null };
        }
      `,
      hints: ['Merge (flat + sort is fine here), dedupe, filter by cursor, slice.', "An item is after the cursor when its ts is smaller, or its ts is equal and its id is smaller. next is only non-null when the filtered list is longer than limit."],
      skills: ['pagination', 'data-transformation'],
      explanation:
        'Shard fan-out for search and feed reads is the same problem: several sorted sources, one page, a cursor that must stay valid. Deduping before applying the cursor ensures a duplicate on another shard cannot reappear on a later page.',
    }),
    writtenEx({
      slug: 'review-feed-design',
      title: 'Design review: the feed v1 proposal',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'pagination'],
      prompt: code`
        A design doc for a social app's home feed proposes:

        - Every post is fanned out on write to every follower, **inside the POST /posts request**, before responding.
        - Timelines store the full post object (text, media URLs, author profile) for each follower.
        - \`GET /feed?offset=40&limit=20\` pages through the timeline.
        - Unfollowing does not touch existing timelines ("old posts will scroll away eventually").

        Expected scale: 50M daily users, 10M posts/day, average 200 followers, and about 2,000 accounts with over 1M followers (top: 80M).
        Review the proposal: identify the problems, estimate the cost of at least one, and propose a design.
      `,
      starter: 'Problems:\n\nEstimate:\n\nProposed design:\n',
      solution: code`
        Problems:
        1. Fan-out inside the request: the 80M-follower account's POST would do 80M inserts before responding; it will time out, and a retry would duplicate inserts. Enqueue fan-out work to background workers with idempotent inserts (dedupe by post id).
        2. Pure push for celebrities: each of the ~2,000 accounts with >1M followers creates write storms and multi-minute delivery delays. Use a hybrid: push for authors below a threshold (say 100k followers), pull celebrity posts at read time and merge.
        3. Full objects in timelines multiply storage by follower count and make edits/deletes impossible to apply. Store post ids (plus ts) and hydrate from a post store/cache at read time.
        4. Offset pagination shows duplicates and skips while new posts arrive. Use keyset cursors on (ts, id), encoded as opaque base64url tokens, validated on decode.
        5. Unfollow leaves the unfollowed author's posts visible, which users report as a bug (and for blocks it is a safety issue). Remove that author's entries from the timeline (async is fine) and filter at read time by the current follow set.
        Estimate: 10M posts x 200 followers = 2B timeline inserts/day (about 23k/s average). With full objects of ~1 KB that is ~2 TB of new timeline data per day; with 16-byte ids it is ~32 GB/day, and capping each timeline at ~800 entries bounds total size to about 50M x 800 x 16 B = 640 GB.
        Proposed design: post service writes the post and an event; fan-out workers push ids to non-celebrity followers' capped timelines; reads merge the pushed timeline with recent posts of followed celebrities, dedupe, hydrate, and page with (ts, id) cursors.
      `,
      rubric: rubric([
        ['async-fanout', 'Moves fan-out out of the request path into background workers, with idempotent (deduped) inserts.'],
        ['hybrid', 'Identifies celebrity write storms and proposes a hybrid push/pull with a follower threshold.'],
        ['ids-not-objects', 'Recommends storing ids in timelines and hydrating at read time, explaining storage and edit/delete consequences.'],
        ['cursor', 'Replaces offset with keyset cursors on (ts, id) and explains the duplicate/skip failure.'],
        ['unfollow', 'Treats unfollow (and blocks) as requiring cleanup or read-time filtering.'],
        ['estimate', 'Gives at least one concrete estimate (insert rate, storage) with units.'],
      ]),
      hints: ['Follow the 80M-follower account\'s post through the system.', 'Ask what happens to page 3 while new posts arrive.'],
      explanation:
        'Feed design is a sequence of tradeoffs between write cost and read cost. Each finding maps to an exercise in this module: async idempotent fan-out, the hybrid split, capped timelines of ids, and keyset cursors.',
    }),
  ],
);

export default module_(M, 'Case study: news feed', [fanout, hybrid]);
