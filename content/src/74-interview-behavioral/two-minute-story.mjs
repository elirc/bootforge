import { lesson, module_, quiz, fillEx, spotEx, matchEx, stepsEx, parsonsEx, writtenEx } from '../_lib.mjs';
import { calibrateEx, estimateEx, interviewEx, reviewEx, typedFlashcard } from '../_formats.mjs';
import { ref, text, transcript, dims, ANSWER_CATEGORIES } from './_local.mjs';

const M = 'two-minute-story';

// ---------- Lesson 1: structure and time budget ----------

const timeBudget = lesson('time-budget', 'Structure and Time Budget', `
## Two minutes is about 300 words

Most people speak at roughly **130 to 160 words a minute** in an interview, a little faster when nervous. A two-minute answer is therefore about **250 to 320 words**. That is short: this paragraph and the next one together are about that long.

Two minutes is a good default for the first telling of a story. It is long enough to show the actions and a result, and short enough to leave the interviewer time to drill in, which is where much of the scoring happens. You can always go deeper when asked. You cannot get back time spent on background.

### A time budget

| Part | Seconds | Words at ~150 wpm |
|---|---|---|
| Headline | 5-10 | 15-25 |
| Situation and Task | 20-30 | 50-75 |
| Actions | 60-75 | 150-190 |
| Result | 15-20 | 40-50 |
| Learning | 5-10 | 15-25 |

### Open with a headline

A **headline** is one sentence that says what the story is about and how it ended: *"This is about the time I cut our invoice export from 40 seconds to 3 by moving it to a background job."* It tells the interviewer which competency to listen for and that there is a result coming, so they do not spend the setup wondering where it is going.

### Worked example: trimming a four-minute draft

A draft of 560 words spends 220 words on background: the company, the team, the history of the service, a colleague's name and role. It spends 180 words on actions and only one sentence on the result.

~~~text
Before (words)            After (words)
Background     220   ->   Headline + S/T   70
Actions        180   ->   Actions         170
Result          20   ->   Result           45
Asides         140   ->   Learning         20
Total          560        Total           305
~~~

The trimming rules used:

1. **Cut history that does not change the actions.** "The service was written in 2017 by a contractor" goes unless the actions depend on it.
2. **Merge the Situation and Task** into two sentences.
3. **Keep every decision and its reason**; cut the steps that anyone would have done ("I opened the logs").
4. **Grow the result** with a number and who it mattered to.
5. **Drop asides** ("funny story, the same week...") entirely.

### When the interviewer interrupts

An interruption at 90 seconds is not a failure; it usually means they have heard enough of one part and want another. Answer the question they asked, briefly. Do not go back to where you were unless they ask you to.

### Common mistakes

- Starting with "So, a bit of background..." and spending a minute there.
- No headline, so the interviewer cannot tell which competency the story is for.
- Rushing the result in the last five seconds, or leaving it out.
- Reading a memorised script, which makes interruptions disastrous.
- Treating every detail as essential. If removing a sentence does not change what the interviewer would write down, remove it.
`, [
  estimateEx({
    slug: 'est-two-minute-words',
    title: 'How long is two minutes?',
    difficulty: 1,
    prompt: 'You want your first telling of a story to take about **two minutes**. Roughly how many words should the spoken answer be?',
    units: ['sentences', 'words', 'pages'],
    answer: [300, 'words'],
    tolerance: 1.5,
    suggestedSeconds: 60,
    assumptionsPrompt: 'How many words a minute do people speak in an interview?',
    solution: 'Interview speech runs at about 130-160 words a minute, so two minutes is roughly 260-320 words. About 300 words is a good target for a written draft.',
    hints: ['Think of a typical speaking rate in words per minute.'],
    explanation: 'Knowing the word budget lets you check a draft before you ever say it out loud. A 600-word draft is a four-minute answer, which almost always means too much setup.',
    skills: ['story-structure'],
  }),
  estimateEx({
    slug: 'est-first-action-seconds',
    title: 'When does the first action arrive?',
    prompt: 'Your written draft has a Situation of **140 words**, a Task of **40 words**, Actions of **120 words** and a Result of **30 words**. You speak at about **150 words a minute**. Roughly how many seconds into the answer do you first describe something you did?',
    givens: ['Speaking rate: about 150 words per minute (2.5 words per second)'],
    units: ['seconds', 'minutes'],
    answer: [72, 'seconds'],
    tolerance: 1.5,
    suggestedSeconds: 90,
    solution: 'The first action comes after the Situation and Task: 140 + 40 = 180 words. At 2.5 words per second that is about 72 seconds, more than half of a two-minute answer before any action.',
    hints: ['Add up everything that comes before the Actions.'],
    explanation: 'This draft spends more than a minute before the scored part begins, and the Actions are shorter than the Situation. The fix is to cut the Situation to two sentences, which moves the first action to about 25 seconds and frees time for the result.',
    skills: ['story-structure'],
  }),
  quiz({
    slug: 'quiz-headline-first',
    prompt: 'Why open a story with a one-sentence **headline** that already gives away the result?',
    options: [
      'It proves to the interviewer that the story actually happened',
      'It tells them which competency and outcome to listen for',
      'It makes the rest of the answer unnecessary to tell in full',
      'It is required by the STAR structure interviewers use',
    ],
    answer: 1,
    hints: ['Think about what the interviewer is doing while you give the background.'],
    explanation: 'A headline lets the interviewer file the story under the right competency and listen for the actions that matter, instead of waiting to find out where it is going. It does not prove anything, it does not replace the story, and STAR does not require it.',
    skills: ['story-structure'],
  }),
  quiz({
    slug: 'quiz-interrupted',
    prompt: 'Ninety seconds into your story, the interviewer cuts in: *"How did you decide on the page size?"* What should you do?',
    options: [
      'Finish your planned story first, then answer the question',
      'Answer that question briefly, then wait for their next one',
      'Apologise for the length and start again with a short version',
      'Say that detail comes up later in the story and keep going',
    ],
    answer: 1,
    hints: ['An interruption is a signal about what they want to hear.'],
    explanation: 'An interruption usually means the interviewer has what they need from one part and wants evidence about another. Answer the question asked, concisely, and let them steer. Pushing on with your plan or restarting ignores the signal.',
    skills: ['story-structure'],
  }),
  stepsEx({
    slug: 'worked-trim-story',
    title: 'Worked example: cutting a draft to two minutes',
    prompt: 'A 520-word draft needs to come down to about 300. Decide what to cut, sentence by sentence.',
    steps: [
      {
        text: 'The draft opens: *"So I joined in 2022. The team was five people, and the codebase was a Rails monolith that had been around since 2015. Our lead, Priya, had come from a payments company."* Then it reaches the problem: reports were timing out for large tenants.',
        question: 'What happens to the opening three sentences?',
        options: [
          'Keep them; context helps the interviewer',
          'Cut them; none of it changes the actions',
          'Keep only the line about the lead, Priya',
          'Move them to the very end of the answer',
        ],
        answer: 1,
      },
      {
        text: 'None of the history changes what the candidate did, so it goes. The new opening is a headline: *"This is about the time I got our tenant reports from timing out to loading in under three seconds."* Next, the Actions section lists nine steps, including "I opened the logs", "I reproduced it locally", "I found the slow query", "I tried an index", "I tried a materialised summary table".',
        question: 'Which steps should stay?',
        options: [
          'All nine, so the interviewer sees the effort',
          'Only the last step, which is what fixed it',
          'The ones with a decision or a finding in them',
          'The ones where other teammates were also involved',
        ],
        answer: 2,
      },
      {
        text: 'Keep the steps with a finding or a decision: the slow query, why the index was not enough ("the query aggregated 2 million rows"), and why the summary table was chosen ("reports could be up to an hour stale, product agreed"). Drop "I opened the logs" and "I reproduced it locally": everyone does those. The draft ends: *"And it worked."*',
        question: 'What should replace "And it worked"?',
        options: [
          'A measured result and who it mattered to',
          'A list of the technologies that were used',
          'A thank-you to the team for their support',
          'A summary of the steps that came before',
        ],
        answer: 0,
      },
      {
        text: 'The result becomes: *"Reports for our ten largest tenants went from timing out to under three seconds, and the account team stopped exporting them by hand for renewal meetings."* The draft is now about 300 words: headline, two sentences of setup, three decisions with reasons, a measured result and one line of learning.',
      },
    ],
    hints: ['For each sentence, ask whether the interviewer would write it down.'],
    explanation: 'Trimming is mostly cutting background and routine steps, then spending the saved words on the result. Decisions and their reasons always stay, because they are the evidence.',
    skills: ['story-structure'],
  }),
  parsonsEx({
    slug: 'parsons-headline-answer',
    title: 'A two-minute answer, in order',
    prompt: 'Arrange the sentences into a two-minute answer: headline, situation and task, two actions, result, learning. Leave out the sentence that does not belong.',
    lines: [
      'This is about the time I stopped our signup emails from landing in spam.',
      'About 30% of new users never confirmed their address, and I owned the email service.',
      'I checked our sending domain and found it had no SPF or DKIM records at all.',
      'I added both records with our provider and moved signup mail to its own subdomain.',
      'Within two weeks, confirmations rose from 70% to 94% of signups.',
      'I now check a domain\'s email authentication before shipping any email feature.',
    ],
    distractors: ['Before that, I had spent two years on the mobile team working on push notifications.'],
    hints: ['The headline comes first and gives away the outcome.', 'The second action uses what the first one found ("both records").'],
    explanation: 'Headline, a one-sentence situation with the task folded in, the finding, the fix that depends on the finding, the measured result, then a habit. The distractor is history that delays the story and changes nothing an interviewer would write down.',
  }),
  calibrateEx({
    slug: 'cal-time-budget',
    title: 'Score three answers for structure and impact',
    prompt: 'Each answer is to **"Tell me about a time you made something faster."** Word counts are shown. Score each from 0 to 3 on each dimension.',
    dimensions: dims('structure', 'impact'),
    samples: [
      {
        title: 'Answer A (600 words, summarised)',
        text: 'Spends the first 250 words on the company, the team and the history of the checkout code. Then: "I looked into it and found some slow calls, and I fixed them with batching and a cache. It was a lot faster after that and people were happy." The remaining 300 words describe an unrelated reorg.',
        scores: [0, 1],
        rationale: 'Setup and an unrelated aside surround one vague action; "a lot faster" is not measured.',
      },
      {
        title: 'Answer B (310 words, summarised)',
        text: 'Opens: "This is about cutting our checkout API from 1.8 s to 300 ms." Two sentences of setup. Three actions: traced the request and found 14 sequential calls to the inventory service; batched them into one; added a 30-second cache for prices because prices change hourly. Result: p95 checkout latency 300 ms, and the cart-abandonment rate dropped from 21% to 17% over the next month. One line of learning.',
        scores: [3, 3],
        rationale: 'Headline, short setup, decisions with reasons, a measured result tied to the business.',
      },
      {
        title: 'Answer C (290 words, summarised)',
        text: 'Starts straight in the problem: "Our search page took 5 seconds." Lists what was done: an index, a debounce, a smaller payload. Ends: "It went down to about a second, which was much better for everyone."',
        scores: [2, 2],
        rationale: 'Good length and order, but no reasons for the choices and a result with no link to users or the business.',
      }
    ],
    hints: ['Length alone does not decide structure: look at where the words go.'],
    explanation: 'Answer A shows that a long answer usually scores low on structure because of what fills it. Answer C is a solid, ordinary answer. Answer B uses the same two minutes to show reasons and a result that someone outside engineering would care about.',
    skills: ['story-structure'],
  }),
  reviewEx({
    slug: 'review-trim-lines',
    title: 'Mark the lines to cut or fix',
    prompt: 'This answer to **"Tell me about a time you improved reliability"** runs long. Flag every line that should be cut or fixed, with its category. Lines that are fine need no flag.',
    diff: transcript(
      'This is about the time I stopped our nightly billing job from failing every few days.',
      'The job had been written years earlier by a contractor who had since left.',
      'It charged about 3,000 customers a night, and I was on the billing team that owned it.',
      'I added logging and found it failed whenever the card provider returned a 503.',
      'I made each charge retry twice with backoff and made the job safe to re-run.',
      'Funny story, that same week our office flooded and we all worked from a cafe.',
      'After that the job was way more reliable.',
      'I now ask "what happens if this runs twice?" for every scheduled job I review.',
    ),
    categories: ANSWER_CATEGORIES,
    issues: [
      { find: 'written years earlier by a contractor', category: 'cut', note: 'History that does not change the actions.' },
      { find: 'office flooded', category: 'cut', note: 'An aside: entertaining, but it costs ten seconds and adds no evidence.' },
      { find: 'way more reliable', category: 'no-evidence', note: 'Say how much: failures per month before and after.' },
    ],
    hints: ['Two lines can simply go. One line needs a number.'],
    explanation: 'The headline, scope line, finding, fix and learning are all doing work. The contractor history and the flood anecdote add time and nothing to score, and "way more reliable" leaves the result unmeasured, for example "failures went from about two a week to none in three months".',
    skills: ['story-structure'],
  }),
  typedFlashcard({
    slug: 'card-headline',
    front: 'What is the one-sentence opener called that says what a story is about and how it ended, before any background? (one word)',
    back: 'A **headline**, for example: "This is about the time I cut our export from 40 seconds to 3."',
    accept: ['headline', 'a headline', 'the headline'],
    explanation: 'The headline tells the interviewer which competency to listen for and that a result is coming.',
  }),
  writtenEx({
    slug: 'write-trim-to-two',
    title: 'Trim a rambling draft to two minutes',
    difficulty: 2,
    prompt: 'Rewrite this 420-word draft as a **two-minute answer of at most 300 words**, with a headline. Keep the facts; you may not add new ones.\n\n> "So, a bit of background. I joined the company in 2022, it does scheduling software for gyms, around 80 people. Our team was the bookings team, four engineers and a PM. The bookings code was one of the oldest parts of the system, written in 2016, and nobody really liked touching it. Anyway, the problem was that gyms kept reporting double bookings for popular classes, so two people would get the last spot. Support was getting maybe 25 tickets a week about it. My manager asked if I could look into it. I started by reading the code, which took a while because it was pretty messy, and I talked to a couple of people who had worked on it before. Eventually I worked out that the booking flow read the remaining spots, then wrote the booking, and two requests could both read 1 spot left at the same time. I thought about adding a lock in the application, but we run four app servers so that would not work. I also thought about a queue, but that felt like a lot of infrastructure. So I changed it to a single conditional update in the database that only succeeds if spots are still above zero, and returns a clear error if not. I added a test that fires 20 bookings at once at a class with 1 spot. We released it on a Wednesday. Since then double bookings basically stopped, I think support said they had one or two in the next month, which were from a different bug. It was a good learning experience for me about concurrency. Also, around then we started doing code reviews more seriously, which was nice."\n\nSelf-assessed.',
    starter: 'Headline:\n\nAnswer:\n',
    solution: 'Headline: This is about the time I stopped gyms\' popular classes from being double-booked.\n\nAnswer: Gyms were reporting two people getting the last spot in a class, about 25 support tickets a week, and my manager asked me to fix it. I read the booking flow and found the race: it read the remaining spots, then wrote the booking, so two requests could both see one spot left. I ruled out a lock in the application, because we run four app servers, and a queue, because it was a lot of new infrastructure for one write. Instead I made the booking a single conditional update in the database that only succeeds while spots are above zero, and returns a clear "class full" error otherwise. I added a test that fires 20 bookings at once at a class with one spot and checks exactly one succeeds. After the release, double-booking tickets went from about 25 a week to none in the next month; the one or two tickets that did come in turned out to be a different bug. What I took from it: when I see read-then-write on shared data, I look for a way to make it one atomic write first. (about 210 words)',
    rubric: [
      { id: 'mid-length', label: 'Mid bar: at most 300 words, opening with a headline that names the outcome.' },
      { id: 'mid-cut-history', label: 'Mid bar: the company, team and code-history background is gone or reduced to one clause.' },
      { id: 'mid-decisions-kept', label: 'Mid bar: keeps both rejected options (app lock, queue) with their reasons, and the chosen fix.' },
      { id: 'mid-result-measured', label: 'Mid bar: the result uses the numbers in the draft (25 tickets a week, none from this bug) without inventing new ones.' },
      { id: 'senior-specific-learning', label: 'Senior bar: replaces "a good learning experience" with a specific habit that follows from the story.' },
    ],
    hints: ['Start by deleting every sentence before "the problem was".', 'The two rejected options are the strongest evidence in the draft: keep them.'],
    explanation: 'The original draft buries a strong story. The decisions about the lock and the queue show judgement and must stay; the history, the "it was messy" asides and the code-review remark go. The result is already in the draft, it just needed to be stated plainly.',
    skills: ['story-structure'],
  }),
]);

// ---------- Lesson 2: "I" versus "we", and numbers ----------

const iAndNumbers = lesson('i-and-numbers', '"I" vs "We", and Numbers You Can Defend', `
## The scorer can only credit what you say you did

Engineers are taught to say "we", and for good reason: software is a team sport and taking credit is unattractive. But in a behavioral round, the interviewer is scoring **you**. Every "we" in the Action section is a sentence they cannot credit to you.

The rule that resolves the tension:

- Say **"I"** for what you personally did, decided or proposed.
- Say **"we"** for team outcomes and shared decisions, and say what your part was.
- **Name other people's roles** when they did important work: "our DBA reviewed the lock plan", "Sam built the UI". This is honest, and it makes your own part more believable, not less.

If you were genuinely one of five equal contributors, pick the part that was yours and tell that.

### Numbers you can defend

A number turns "it improved" into evidence. Useful kinds: **before and after** (latency, error rate, time spent), **scale** (rows, users, tenants, requests a second), **time** (weeks saved, how fast you rolled back), **money or tickets**.

Rules for numbers:

1. **Round honestly.** "About 40%" is fine; "39.7%" invites "how did you measure that?".
2. **Know how it was measured.** Be ready for the follow-up: dashboards, a query, a support-ticket count.
3. **If you do not know, say so and give what you do know:** "I don't have the exact number; the alerts went from daily to about once a month."
4. **Never invent.** A made-up number that falls apart under one follow-up costs more than having no number.

### Worked example: rewriting a "we" paragraph

~~~text
Before:
  We noticed the import was slow. We looked into it and we
  found the problem was N+1 queries. We fixed it and it was
  a lot faster.

After:
  I noticed imports for our biggest tenant took 20 minutes.
  I profiled one run and found 12,000 queries, one per row.
  I rewrote the loader to batch rows in groups of 500, and
  Mei on my team added the progress bar so support could see
  it moving. The same import now takes about 90 seconds.
~~~

Line by line: "I noticed" and "I profiled" make the finding yours. "12,000 queries" is a number you can defend (you saw it in the profile). Mei's part is named with her role, which makes the story more credible. "About 90 seconds" is rounded and measured.

### Common mistakes

- Saying "we" for everything out of modesty, so nothing can be credited to you.
- Overcorrecting into "I did everything", which collapses when the interviewer asks who else worked on it.
- Precise-sounding numbers you cannot explain.
- Leaving out the number you *do* have because it is not impressive. A modest real number beats none.
`, [
  quiz({
    slug: 'quiz-we-to-i',
    prompt: 'Which rewrite of *"We fixed the slow export"* is best for a behavioral answer?',
    options: [
      'The team fixed the slow export together after a few days of work.',
      'I found the unbounded query; Sam and I paged it, and I wrote the tests.',
      'I fixed the whole export by myself while the rest of the team watched.',
      'We all fixed the slow export together, which was a great example of teamwork.',
    ],
    answer: 1,
    hints: ['The best version credits the candidate and is honest about others.'],
    explanation: 'The second option says what the candidate found and did, and names a teammate\'s share honestly. "The team" and "we all" hide the candidate. "By myself while the rest of the team watched" overclaims and disparages colleagues, and it will not survive "who else worked on it?".',
    skills: ['story-structure'],
  }),
  quiz({
    slug: 'quiz-unknown-number',
    prompt: 'The interviewer asks *"How much faster was it?"* and you do not remember the exact figure. What is the best answer?',
    options: [
      'Roughly 37.5% faster, if I remember the dashboard right.',
      'Pages went from several seconds to under one, by our logs.',
      'Much faster. Everyone could feel the difference right away.',
      'I would rather not guess, since I do not have the data now.',
    ],
    answer: 1,
    hints: ['Give the most precise thing you actually know, and say where it came from.'],
    explanation: 'A rounded figure with its source is honest and still evidence. A precise-sounding guess invites "how did you measure that?", "much faster" gives nothing to write down, and refusing to answer throws away what you do know.',
    skills: ['story-structure'],
  }),
  spotEx({
    slug: 'spot-we-line',
    format: 'pr-review',
    title: 'The line that hides the candidate',
    prompt: 'After this ownership answer, the interviewer\'s note reads: *"Key fix described as a team action; unclear what the candidate did."* Click the line responsible.',
    code: text(
      'Our order confirmation emails were going out twice for about 5% of orders.',
      'I owned the checkout service, so I took the ticket.',
      'I traced it to the payment webhook being retried by the provider.',
      'We ended up making the handler idempotent so retries were ignored.',
      'Duplicate emails dropped to zero, and support closed the related tickets.',
    ),
    bugLines: [4],
    hints: ['Which line describes the fix, and who is its subject?'],
    explanation: 'Line 4 is the fix, the most important action, and it is the only one in "we". The interviewer cannot tell whether the candidate designed the idempotency key, reviewed someone else\'s change or watched. "I made the handler idempotent by storing the provider\'s event id and skipping repeats" would carry it.',
    skills: ['story-structure'],
  }),
  stepsEx({
    slug: 'worked-we-to-i',
    title: 'Worked example: finding your part in a team story',
    prompt: 'A candidate worked on a migration with three teammates. Find the part of the story that is theirs.',
    steps: [
      {
        text: 'The story: four engineers moved the app from one big database to a database per region. The candidate wrote the first draft of the plan, built the tool that copied tenants across, and ran the cutover for the EU region. Teammates did the other regions and the monitoring.',
        question: 'Which part should the candidate centre the story on?',
        options: [
          'The whole migration, told as "we"',
          'The plan and the copy tool they built',
          'The monitoring, since it was critical',
          'The regions they did not personally do',
        ],
        answer: 1,
      },
      {
        text: 'The plan and the copy tool are theirs, so they carry first-person actions and decisions. The candidate drafts: *"I wrote the migration plan and built the copy tool."*',
        question: 'How should teammates\' work appear in the story?',
        options: [
          'Left out, so the answer stays focused on the candidate',
          'Named briefly with their roles, such as monitoring',
          'Described in detail so the interviewer sees fairness',
          'Folded into "we" to keep the tone suitably modest',
        ],
        answer: 1,
      },
      {
        text: 'One clause is enough: *"Ana and Raj ran the US and APAC cutovers and Lee built the dashboards."* It is honest and makes the candidate\'s part believable. Now the candidate adds the decision they made: *"I chose to copy tenants one at a time with a read-only window of about a minute each, instead of one big outage, because our largest customers had contracts that limited downtime."*',
      },
    ],
    hints: ['Your part is what you would be able to explain in depth under follow-up.'],
    explanation: 'In a team project, tell the part you can explain in depth, credit others briefly by role, and add the decision you made with its reason. That gives the interviewer something to credit without overclaiming.',
    skills: ['story-structure'],
  }),
  matchEx({
    slug: 'match-vague-to-measured',
    prompt: 'Match each vague claim to the measured version a candidate could defend.',
    pairs: [
      ['"The page got a lot faster."', 'p95 load time went from 4 s to 600 ms.'],
      ['"Support was much happier."', 'Related tickets fell from 30 a week to 3.'],
      ['"We saved a lot of time."', 'Month-end close went from 3 days to half a day.'],
      ['"It was a big migration."', 'It moved 1.2 billion rows across 14 tables.'],
      ['"Deploys got safer."', 'Rollbacks went from twice a month to none in a quarter.'],
    ],
    hints: ['Each measured version answers "how much?" for the same claim.'],
    explanation: 'Every vague claim has a measurable version: latency, ticket counts, time spent, scale, incident frequency. Preparing one number per story is the cheapest improvement you can make.',
  }),
  calibrateEx({
    slug: 'cal-ownership-language',
    title: 'Score three answers for ownership and impact',
    prompt: 'The question was **"Tell me about a project you are proud of."** Score each answer from 0 to 3 on each dimension.',
    reviewOf: ref(M, 'i-and-numbers', 'int-what-did-you-do'),
    dimensions: dims('ownership', 'impact'),
    samples: [
      {
        title: 'Answer A',
        text: 'We rebuilt the onboarding flow. We did a lot of research and we redesigned the steps, and we A/B tested it. Activation went up 12% in the test group. It was a really strong team effort.',
        scores: [0, 3],
        rationale: 'A clear, measured result, but every action is "we": nothing can be credited to the candidate.',
      },
      {
        title: 'Answer B',
        text: 'I built the new onboarding flow end to end. I did all the user research myself, ran the interviews, wrote up the findings, did the design in Figma, built every screen, set up the A/B test, wrote the analytics events and presented the results to leadership. The rest of the team was busy with other work, so honestly it was pretty much a one-person project from start to finish. Activation went up a lot.',
        scores: [1, 1],
        rationale: 'A long list that claims everything, which invites doubt, and the result is unmeasured. The overclaim is likely to collapse under follow-up.',
      },
      {
        title: 'Answer C',
        text: 'Our designer led the research; I owned the build. I split the flow so users could skip the integrations step and come back later, because the funnel showed 40% dropping off there. I also built the A/B assignment so each user stayed in one group. Activation went up 12% in the test group, and the skip option is now used by about a third of new users.',
        scores: [3, 3],
        rationale: 'Credits the designer by role, owns the build and a reasoned decision, and gives measured results.',
      },
    ],
    hints: ['Ownership is not the same as claiming everything.'],
    explanation: 'Answer A has the impact but hides the person. Answer B swings the other way and loses credibility. Answer C shows what a good answer does: divide credit honestly, then show your decision and its reason.',
    skills: ['story-structure'],
  }),
  reviewEx({
    slug: 'review-revised-draft',
    title: 'Review a revised draft',
    prompt: 'A candidate revised their story after feedback that it was "too much we". Removed lines start with **-**, added lines with **+**. Flag each **added** line that introduces a new problem, with its category. Removed lines and fine additions need no flag.',
    diff: [
      '@@ -1,6 +1,7 @@',
      ' Our billing exports were timing out for large customers.',
      '-We looked into it and we found the query was the problem.',
      '+I profiled the export and found one query scanning every invoice ever issued.',
      '-We fixed it.',
      '+I paged the query by month and added an index on tenant and issued date.',
      '+Honestly the original author should never have written it that way.',
      '+Exports got 94.37% faster, which I calculated precisely.',
      ' Support stopped escalating export timeouts after that.',
    ].join('\n'),
    categories: ANSWER_CATEGORIES,
    issues: [
      { find: 'original author should never', category: 'blame', note: 'A new jab at a colleague. It adds nothing and reads as blame.' },
      { find: '94.37% faster', category: 'no-evidence', note: 'False precision with no method given; say "from about 2 minutes to 7 seconds, from our job logs".' },
    ],
    hints: ['Two of the four added lines are improvements. The other two create new concerns.'],
    explanation: 'The first two additions fix the original problem: they say what the candidate found and did. The third adds a blame sentence that was not there before, and the fourth swaps a missing number for a suspiciously precise one with no method. A good revision fixes one problem without creating two.',
    skills: ['story-structure'],
  }),
  interviewEx({
    slug: 'int-what-did-you-do',
    title: 'Mock round: "What did you do, specifically?"',
    prompt: 'You told a story about your team moving a slow report to a background job. The interviewer keeps drilling into your part. Your real part: you found the cause, designed the job table and wrote the retry logic; a teammate built the UI for job status.',
    dimensions: [['ownership', 'Ownership', 2], ['candor', 'Candor', 1], ['impact', 'Impact', 1]],
    threshold: 5,
    nodes: {
      opening: { text: 'You said "we moved it to a background job". What was your part?', responses: [
        { text: 'I found why it was slow, designed the job table and wrote the retry logic.', next: 'credit', scores: { ownership: 2, candor: 1 } },
        { text: 'I was involved in most of it; it was really a whole-team effort, honestly.', next: 'press', scores: { ownership: -1 } },
        { text: 'I built all of it myself: the job, the table, the retries and the status UI.', next: 'ui', scores: { candor: -2 } },
      ] },
      press: { text: 'I hear that. But if I asked your teammates, what would they say you did?', responses: [
        { text: 'That I found the cause, designed the job table and wrote the retry logic.', next: 'credit', scores: { ownership: 2, candor: 1 } },
        { text: 'Probably that I helped out a lot and was generally a good person to work with.', next: 'end', scores: { ownership: -1 } },
        { text: 'I am not really sure, we never talked about who did which parts of the work.', next: 'end', scores: { ownership: -1, candor: 0 } },
      ] },
      ui: { text: 'Including the status UI? Walk me through how you built that page.', responses: [
        { text: 'Actually, I overstated that. Mei built the UI; I built the job and retries.', next: 'credit', scores: { candor: 3, ownership: 1 } },
        { text: 'It was a standard React page that polled an endpoint, nothing special in it.', next: 'end', scores: { candor: -1 } },
        { text: 'I do not remember the details of the UI now, it was quite a while ago.', next: 'end', scores: { candor: -1 } },
      ] },
      credit: { text: 'Good. Why a job table rather than a message queue?', responses: [
        { text: 'We already had Postgres; a table with a status column needed no new infra.', next: 'result', scores: { ownership: 1 } },
        { text: 'Queues are overkill for most things, so I tend to avoid them on principle.', next: 'result', scores: { ownership: -1 } },
        { text: 'My lead suggested a table, so I went with that and did not look further.', next: 'result', scores: { ownership: 0 } },
      ] },
      result: { text: 'And what changed for users?', responses: [
        { text: 'Report timeouts went from daily to none; reports arrive by email in ~2 min.', scores: { impact: 2 } },
        { text: 'It was much better, and the users were happy with how it turned out.', scores: { impact: 0 } },
        { text: 'We shipped it on time, which was the main goal for that quarter for us.', scores: { impact: -1 } },
      ] },
      end: { text: 'All right. Let us move on.' },
    },
    hints: ['State your real part plainly; credit the teammate for the UI.', 'If you overstate, correct it at once.'],
    explanation: 'The interviewer is testing two things at once: what you did, and whether your account holds up. The best walk states the real part, gives a reason for the job table that came from the situation (Postgres already there), and ends on a measured result. Overclaiming the UI is recoverable only by correcting it immediately; defending it ends the round badly.',
    skills: ['story-structure', 'behavioral-signals'],
  }),
  fillEx({
    slug: 'fill-i-we-rule',
    mode: 'text',
    prompt: 'Complete the rule for pronouns in a behavioral answer.',
    template: 'Say "___" for what you personally did or decided, say "___" for team outcomes, and name other people\'s ___ when they did important work.',
    blanks: [['I'], ['we'], ['roles', 'role', 'parts', 'part']],
    hints: ['The third blank is what you name instead of hiding them in "we".'],
    explanation: 'First person for your actions, plural for shared outcomes, and named roles for others keeps the answer both honest and creditable.',
  }),
  writtenEx({
    slug: 'write-we-to-i',
    title: 'Rewrite a "we" story',
    difficulty: 2,
    prompt: 'Rewrite this answer so the interviewer can credit the candidate, without overclaiming. Use only the facts given in the notes below; add a measured result from them.\n\n> "We had a problem with our search being slow. We looked at it and decided to add an index. We also changed the frontend. We tested it and released it, and it was a lot better."\n\nThe candidate\'s private notes: *I ran EXPLAIN and saw a full scan on 3M rows. I chose a composite index on (tenant_id, updated_at) after trying a single-column one that the planner ignored. Jo changed the frontend to debounce typing. I wrote the load test. p95 went from 3.2 s to 280 ms.*\n\nSelf-assessed.',
    starter: '',
    solution: 'Search on our main list page was taking over three seconds. I ran EXPLAIN on the query and saw a full scan over about 3 million rows. I first tried a single-column index, but the planner ignored it, so I added a composite index on tenant id and updated-at, which matched how the query filtered and sorted. Jo, on my team, changed the frontend to debounce typing so we sent fewer queries. I wrote a load test that replays a day of real search terms. p95 search time went from 3.2 seconds to about 280 milliseconds.',
    rubric: [
      { id: 'mid-first-person', label: 'Mid bar: the finding, the index choice and the load test are stated in the first person.' },
      { id: 'mid-credit-jo', label: 'Mid bar: Jo\'s frontend change is credited to Jo, not claimed and not hidden in "we".' },
      { id: 'mid-measured', label: 'Mid bar: the result uses the measured numbers from the notes (3.2 s to 280 ms) without inventing others.' },
      { id: 'senior-why-composite', label: 'Senior bar: explains why the composite index was chosen (the single-column index was ignored; it matches the filter and sort).' },
    ],
    hints: ['Go through the notes and assign each fact to a person.', 'Which fact in the notes shows judgement rather than effort?'],
    explanation: 'The facts were all there; they were just hidden by "we". Assigning each one to its owner, keeping the failed first attempt (which shows reasoning), and ending with the real numbers turns an unscoreable answer into a strong one.',
    skills: ['story-structure'],
  }),
]);

export default module_(M, 'Telling a Story in Two Minutes', [timeBudget, iAndNumbers]);
