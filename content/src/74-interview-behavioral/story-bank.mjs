import { lesson, module_, quiz, flashcard, fillEx, spotEx, matchEx, stepsEx, parsonsEx, writtenEx } from '../_lib.mjs';
import { calibrateEx, typedFlashcard } from '../_formats.mjs';
import { ref, text, dims } from './_local.mjs';

const M = 'story-bank';

// ---------- Lesson 1: STAR and CAR ----------

const starCar = lesson('star-and-car', 'STAR, CAR and What Each Part Is For', `
## A structure is a promise to the listener

Interviewers hear dozens of stories a week. A predictable structure lets them find the evidence quickly. The most common one is **STAR**:

| Part | What it answers | Rough share of a 2-minute answer |
|---|---|---|
| **Situation** | Where and when, how big, why it mattered | 10-15% |
| **Task** | What *you* were responsible for, or the goal you set | 5-10% |
| **Action** | What you did, step by step, and why | 50-60% |
| **Result** | What changed, measured if possible | 15-20% |

Many people add an **L** for **Learning**: one sentence on what you took from it or changed afterwards. **CAR** (Context, Action, Result) is a compact variant that folds Situation and Task into one short Context. Use whichever you like. The point of both is the same: **most of your time goes to Action**, because that is the part that gets scored.

### Situation versus Task

The Situation is the world ("checkout errors had doubled after a payment provider change"). The Task is your piece of it ("I was on call and owned getting the error rate back under 1%"). Skipping the Task is a quiet but costly mistake: without it, the interviewer cannot tell whether you were the owner, a helper or a bystander, so they cannot judge the actions that follow.

### Worked example: raw memory to STAR

Raw memory: *"The CSV import kept breaking for that big customer and support was annoyed and I fixed the parser and added some tests and I think they were happy."*

~~~text
S  Our bulk CSV import failed for our largest customer, about
   40,000 rows a week, and support was fixing files by hand.
T  I owned the import service, and my goal was to make their
   files load without manual edits.
A  I collected their last ten files and found three causes:
   quoted commas, a UTF-8 byte-order mark and dates in two
   formats. I fixed the parser for the first two and, for dates,
   added a per-customer format setting instead of guessing,
   because guessing would silently swap day and month.
   I added the ten real files as test fixtures.
R  Their imports ran without manual edits for the next quarter,
   and import-related support tickets fell from about 15 a week
   to 2.
L  I now ask for real sample files before touching any parser.
~~~

Line by line: the Situation gives scale (40,000 rows) and stakes (manual fixing). The Task says the candidate owned it. The Action is the longest part, includes a decision with a reason (a setting instead of guessing), and is first-person. The Result is measured. The Learning is one sentence, and it is something they do now.

### Common mistakes

- A Situation that takes a minute, so the actions arrive when the interviewer is already writing "rambling".
- No Task, so the interviewer cannot tell what you owned.
- Actions written as a list of what the team did ("we had meetings, we decided, we built").
- A Result that is just "we shipped it". Shipping is an action. The result is what changed for someone.
- A Learning that is generic ("testing is important") rather than a habit you can name.
`, [
  quiz({
    slug: 'quiz-task-vs-situation',
    prompt: 'Which sentence is the **Task** in a STAR story, not the Situation?',
    options: [
      'Checkout errors doubled after we switched payment providers.',
      'I was on call, so getting errors back under 1% was my job.',
      'The company had about 200 engineers across four offices.',
      'It was the week before our biggest sales event of the year.',
    ],
    answer: 1,
    hints: ['The Task says what *you* were responsible for.'],
    explanation: 'The Task names your responsibility or goal, which tells the interviewer how to read the actions that follow. The other three are Situation: the problem, the company and the timing. The company size is also probably cuttable.',
    skills: ['story-structure'],
  }),
  typedFlashcard({
    slug: 'card-star-action',
    front: 'In a STAR answer, which part should take most of your speaking time? (one word)',
    back: '**Action**: roughly half or more of the answer, because it is the part that is scored.',
    accept: ['action', 'actions', 'the action', 'the actions'],
    explanation: 'The Situation and Task only set up the actions. The Result shows they worked. The Action is where the evidence for the competency lives.',
  }),
  matchEx({
    slug: 'match-star-parts',
    prompt: 'Match each sentence from one story to its STAR part.',
    pairs: [
      ['Our nightly invoice export failed about three times a week.', 'Situation'],
      ['I owned the export job, so fixing it was mine.', 'Task'],
      ['I split the export into pages of 1,000 invoices and made each page retryable.', 'Action'],
      ['Failures went to zero for the next two months.', 'Result'],
      ['Now I check every batch job for an unbounded query before it ships.', 'Learning'],
    ],
    hints: ['Ask of each sentence: is it the world, my responsibility, my move, what changed, or what I do now?'],
    explanation: 'Labelling your own sentences this way is a fast self-check: if you cannot find an Action sentence that starts with "I", the story is not ready.',
  }),
  parsonsEx({
    slug: 'parsons-star-story',
    title: 'Put a STAR story in order',
    prompt: 'Arrange the sentences into a STAR story (Situation, Task, Action, Action, Result, Learning). Leave out the sentence that does not belong.',
    lines: [
      'Our search page timed out for accounts with more than 50,000 records.',
      'I owned the search API, so the fix was mine to deliver that sprint.',
      'I profiled the slowest query and found it scanned the whole table for every keystroke.',
      'Based on that profile, I added a composite index and a 300 ms debounce on the client.',
      'After both changes, p95 search time fell from 8 seconds to 400 ms.',
      'Since then I profile before I propose any performance fix.',
    ],
    distractors: ['We all worked really hard on it and eventually the team got it sorted out.'],
    hints: ['The second action refers back to the first one ("Based on that profile").', 'The distractor hides who did what.'],
    explanation: 'Situation (the timeout), Task (the candidate owned the API), two Actions where the second depends on the first, a measured Result, then a one-line Learning. The distractor is the sentence that would make the interviewer write "unclear what the candidate did".',
  }),
  stepsEx({
    slug: 'worked-raw-to-star',
    title: 'Worked example: a rambling memory becomes a STAR story',
    prompt: 'Turn a raw memory into a STAR story, one decision at a time.',
    steps: [
      {
        text: 'Raw memory: *"The admin dashboard was really slow and people complained, my manager asked me to look at it, there were a bunch of issues, I fixed some queries and it was better."* The first job is the Situation.',
        question: 'Which Situation sentence is strongest?',
        options: [
          'The admin dashboard was slow and people complained a lot.',
          'The dashboard took 12 s to load for our 30 biggest accounts.',
          'Our company had a large admin dashboard used by everyone.',
          'Performance had been a problem across the whole product for years.',
        ],
        answer: 1,
      },
      {
        text: 'A number and a scope ("12 s", "30 biggest accounts") make the Situation concrete in one sentence. Next, the Task. The memory says the manager asked them to look at it.',
        question: 'Which Task sentence keeps the candidate honest and still shows ownership?',
        options: [
          'I decided on my own to fix the dashboard for everyone.',
          'My manager gave me the ticket; I set a goal of under 2 s.',
          'The team was asked to look into the slow dashboard.',
          'Somebody had to fix it, so it ended up being me in the end.',
        ],
        answer: 1,
      },
      {
        text: 'Being assigned the work is fine; setting a concrete goal ("under 2 s") is the ownership. Claiming you decided alone would be untrue, and "the team" hides you. Now the Action. "Fixed some queries" is too thin.',
        question: 'What should the Action section add first?',
        options: [
          'How you found the cause, then what you changed and why',
          'A list of every query you looked at during the work',
          'The names of everyone else who was working on it at the time',
          'How busy the rest of your sprint was at the time',
        ],
        answer: 0,
      },
      {
        text: 'Action: *"I traced the page and found 41 queries per load, one per account widget. I replaced them with one grouped query and cached the result for 60 seconds, since the numbers only update hourly."* Result: *"Load time fell to 1.4 s and the complaints in the support channel stopped."* The reason for the 60-second cache is the kind of decision interviewers write down.',
      },
    ],
    hints: ['Each STAR part should survive the question "how would the interviewer write this down?"'],
    explanation: 'Making each part concrete, with a number, an owner and a reason, turns a forgettable memory into four or five notes an interviewer can score.',
    skills: ['story-structure'],
  }),
  calibrateEx({
    slug: 'cal-structure-impact',
    title: 'Score three answers on structure and impact',
    prompt: 'The question was **"Tell me about a time you improved something for your users."** Score each answer from 0 to 3 on each dimension.',
    dimensions: dims('structure', 'impact'),
    samples: [
      {
        title: 'Answer A',
        text: 'So, background: I joined the company in 2021, it was a Series B startup, about 60 people, and the product was a scheduling tool for clinics. My team was four people, and we had a PM called Jo who had come from a bank. We had a lot of tech debt from the founders. Anyway, one thing we did was make the calendar faster. People liked it.',
        scores: [1, 1],
        rationale: 'Almost all setup; the one action arrives at the end and the result is "people liked it".',
      },
      {
        title: 'Answer B',
        text: 'Clinic staff had to re-enter a patient\'s details for every repeat booking, about 40 seconds each. I owned the booking form. I added "book again" on past appointments, which pre-fills everything but the date, and I kept the old flow for new patients. Repeat bookings now take about 8 seconds, and the clinics that use it most book 20% more repeat appointments.',
        scores: [3, 3],
        rationale: 'Short setup, clear ownership, a specific action with a decision, a measured result tied to the clinics\' business.',
      },
      {
        title: 'Answer C',
        text: 'Our date picker was confusing on mobile. I replaced it with the native input on small screens, which took about a week, and I tested it on a few phones. Afterwards there were fewer complaints about it.',
        scores: [2, 1],
        rationale: 'Well-ordered and first-person, but the result is soft ("fewer complaints") with no number or observation.',
      },
    ],
    hints: ['Count how much of each answer comes before the first action.'],
    explanation: 'Answer A is the classic setup sprawl: an interviewer will write "long background, little action". Answer C is tidy but the impact is soft. Answer B shows the pattern to copy: one line of situation, the action and decision, then a number that matters to the user.',
    skills: ['story-structure'],
  }),
  spotEx({
    slug: 'spot-no-result',
    format: 'pr-review',
    title: 'The result that is not a result',
    prompt: 'The interviewer\'s note on this answer says: *"Result: none given."* The candidate thinks they gave one. Click the line they meant as the result.',
    code: text(
      'Our password-reset emails were arriving up to an hour late.',
      'I owned the notifications service that sent them.',
      'I found they shared a queue with the weekly digest, which sends 200,000 emails on Mondays.',
      'I moved transactional emails to their own queue with a higher priority.',
      'We shipped the change on a Tuesday and moved on to the next project.',
    ),
    bugLines: [5],
    hints: ['Shipping is something you do. What changed for the users?'],
    explanation: 'Line 5 reports delivery, not an outcome. The interviewer wanted to hear what happened to reset-email delay, for example "resets now arrive within 30 seconds, even on Mondays". Without it, the strong action in line 4 has nothing to show it worked.',
    skills: ['story-structure'],
  }),
  fillEx({
    slug: 'fill-star-words',
    mode: 'text',
    prompt: 'Complete the summary of the STAR and CAR structures.',
    template: 'STAR stands for Situation, ___, Action, Result. CAR folds the first two into one short ___. In both, the ___ should take most of the time.',
    blanks: [['Task'], ['Context'], ['Action', 'Actions']],
    hints: ['CAR is Context, Action, Result.'],
    explanation: 'The structures differ only in how the setup is split. Both put the weight on what you did.',
  }),
  writtenEx({
    slug: 'write-first-star',
    title: 'Draft your first STAR story',
    difficulty: 2,
    prompt: 'Write one STAR story (with a one-line Learning) from your own work, for the question **"Tell me about a time you solved a problem that was slowing your team or users down."** Aim for 200-300 words. If you do not have a work example, use a side project or study project, and say so in the Situation: honesty about scope is better than an inflated story.\n\nThis is **self-assessed**: tick a rubric item only if a skeptical reader could find it in your text. Mid bar items are the required level; Senior bar items are optional extras.',
    starter: 'Situation:\n\nTask:\n\nAction:\n\nResult:\n\nLearning:\n',
    solution: 'Situation: Our team\'s pull requests waited about two days for a first review, and releases were bunching up at the end of each sprint.\n\nTask: I was not the lead, but I had complained about it twice, so I offered to own a fix for one month.\n\nAction: I exported three months of PR data and found that 60% of the wait was PRs over 600 lines, which nobody wanted to start. I proposed two changes in the team channel: a soft limit of 400 lines with a short "how to split" guide, and a rotating reviewer of the day. I wrote the guide and set up the rotation in our chat tool. I did not propose a hard CI block on size, because two teammates worried about refactors, and a soft limit got agreement in one meeting.\n\nResult: After a month, median time to first review fell from about 2 days to 5 hours, and we stopped having end-of-sprint release crunches. The team kept the rotation after my month ended.\n\nLearning: I now bring a small data export to any process complaint before proposing a fix. It turned a vague grumble into a decision in one meeting.',
    rubric: [
      { id: 'mid-concrete-situation', label: 'Mid bar: the Situation fits in one or two sentences and includes a number or a concrete scope.' },
      { id: 'mid-task-owner', label: 'Mid bar: the Task says what you were responsible for, honestly (assigned, volunteered or a side project).' },
      { id: 'mid-first-person', label: 'Mid bar: every Action sentence says what you did, in the first person.' },
      { id: 'mid-real-result', label: 'Mid bar: the Result says what changed for users or the team, not only that it shipped.' },
      { id: 'senior-decision-reason', label: 'Senior bar: the Action includes a decision with its reason, including an option you chose not to take.' },
      { id: 'senior-learning-applied', label: 'Senior bar: the Learning names a habit you now use, with evidence you used it again.' },
    ],
    hints: ['Write the Result first; if you cannot, pick a different story.', 'Read each Action sentence and check that it starts with "I".'],
    explanation: 'A first draft that meets the Mid bar is already better than most answers interviewers hear: short setup, a clear owner, first-person actions and a real result. The Senior bar items add the reasoning and the lasting change that interviewers associate with judgement.',
    skills: ['story-structure'],
  }),
]);

// ---------- Lesson 2: choosing stories that cover the competencies ----------

const coverage = lesson('coverage', 'Choosing Stories That Cover the Competencies', `
## A story bank is a small set of stories you know cold

You cannot prepare an answer for every question, but you can prepare **six to ten stories** that, between them, cover the competencies behavioral rounds usually probe:

- **Ownership:** you took responsibility beyond your assignment.
- **Conflict:** a real disagreement about substance, resolved well.
- **Failure:** something went wrong and part of it was yours.
- **Ambiguity:** you made progress without a clear spec or answer.
- **Influence:** you changed what another person or team did, without authority over them.
- **Growing others:** you helped someone get better at their job.
- Often also **delivery under pressure** and **customer focus**.

Each story usually covers two or three of these, depending on which part you emphasise. The same migration story can be an ambiguity story (the plan was unclear), a conflict story (another team disagreed) or a failure story (the first attempt locked a table).

### What makes a story worth keeping

- **Recent:** the last two or three years, so it reflects how you work now.
- **Yours:** you made decisions in it; you were not a bystander.
- **Real stakes:** a failure that cost something, a conflict that could have gone either way.
- **At your target level:** scope that matches the role (Module 6 covers this).
- **Varied:** not all from the same project or the same month.

### Worked example: a coverage matrix

~~~text
                       Own  Confl  Fail  Ambig  Infl  Grow
1 CSV import fixes      X           X
2 Tenant-id migration   X     X            X
3 Review-time rotation  X                        X
4 Pricing cache debate        X                  X
5 Reset-email outage    X           X
6 New-hire pairing                                     X
~~~

Reading it: ownership is covered four times, failure twice, ambiguity once and growing others once. Ambiguity and growing others each rely on a single story. If the interviewer asks two ambiguity questions, you have nothing left. The fix is not to invent a story; it is to look at existing ones. The tenant-id migration (2) started with no agreed plan, so it can also carry ambiguity, and the pricing cache debate (4) can be told as ambiguity if you emphasise that nobody knew how often prices changed. Then find one more real growing-others story, even a small one.

For each story, keep a **card**: a one-line headline, two or three numbers, your key decision and its reason, and what you would change. You memorise the card, not a script.

### Common mistakes

- One "hero" story stretched across every question; by the third use it sounds rehearsed and thin.
- Failure stories that are not failures, or where the failure was entirely someone else's.
- Stories from many years ago, which suggest nothing recent is worth telling.
- Memorising a script word for word, which collapses at the first unexpected follow-up.
- Picking stories for how impressive the project was rather than for what *you* did in it.
`, [
  quiz({
    slug: 'quiz-best-failure-story',
    prompt: 'You need a **failure** story for your bank. Which candidate story is the best choice?',
    options: [
      'A launch that slipped because the vendor\'s API was down for a week',
      'A migration of yours that locked a table for four minutes at peak',
      'A project that went perfectly, though it was tense at the start',
      'A time you worked too many late nights to meet a deadline',
    ],
    answer: 1,
    hints: ['A good failure story has a real cost, and part of the cause is yours.'],
    explanation: 'The table lock is a real failure with a cost, and it was the candidate\'s change, so there is something to own and learn from. The vendor outage was not their failure, the smooth project is not a failure at all, and the late nights is a humble-brag.',
    skills: ['story-structure'],
  }),
  quiz({
    slug: 'quiz-story-reuse',
    prompt: 'In one loop, two interviewers ask about ambiguity, and you have used your best ambiguity story already. What is the best move?',
    options: [
      'Tell the same story again in exactly the same way',
      'Tell a different story that also had an unclear plan',
      'Say you have already answered that one earlier today',
      'Make up a smaller story so you have something new',
    ],
    answer: 1,
    hints: ['Interviewers compare notes in the debrief.'],
    explanation: 'Debriefs read notes side by side, so a repeated story gives one data point instead of two. A second real story with a different emphasis is best, which is why a bank needs overlap. Inventing a story is dishonest and tends to fall apart under follow-up.',
    skills: ['story-structure'],
  }),
  matchEx({
    slug: 'match-question-competency',
    prompt: 'Match each question to the competency it is probing.',
    pairs: [
      ['"Tell me about a time you had to decide without all the information."', 'Ambiguity'],
      ['"Tell me about a time you convinced another team to change their plan."', 'Influence'],
      ['"Tell me about a time you helped a colleague improve."', 'Growing others'],
      ['"Tell me about a mistake you made and what you learned."', 'Failure'],
      ['"Tell me about a time you pushed back on your manager."', 'Conflict'],
      ['"Tell me about something you fixed that was not your job."', 'Ownership'],
    ],
    hints: ['Look for the key phrase: without information, convinced, helped, mistake, pushed back, not your job.'],
    explanation: 'Questions are worded to point at one competency. Recognising it in the first second lets you pick the right story from your bank while the interviewer is still talking.',
  }),
  typedFlashcard({
    slug: 'card-ambiguity-question',
    front: 'Which competency does "Tell me about a time you had to make progress without a clear spec" probe? (one word)',
    back: '**Ambiguity**: making progress while the problem or the answer is unclear.',
    accept: ['ambiguity', 'dealing with ambiguity', 'handling ambiguity'],
    explanation: 'Ambiguity stories show how you turned a vague situation into something concrete: what you asked, measured or tried first.',
  }),
  stepsEx({
    slug: 'worked-coverage-gaps',
    title: 'Worked example: finding and filling gaps in a story bank',
    prompt: 'A candidate has five stories. Work out where the bank is thin and what to do about it.',
    steps: [
      {
        text: 'The bank: (1) fixing a flaky deploy script, (2) a disagreement with a designer about a form, (3) an outage the candidate caused with a bad config, (4) another flaky deploy fix, (5) helping an intern set up tests. Each story is tagged: 1 and 4 with ownership, 2 with conflict, 3 with failure and ownership, 5 with growing others.',
        question: 'Which competency is missing entirely?',
        options: ['Ownership and failure', 'Influence and ambiguity', 'Conflict and failure', 'Growing others and conflict'],
        answer: 1,
      },
      {
        text: 'Nothing is tagged influence or ambiguity. Before writing new stories, check the existing ones. The designer disagreement (2) ended with the candidate convincing the designer using session recordings.',
        question: 'Which tag can story 2 also carry?',
        options: ['Failure', 'Influence', 'Growing others', 'None, keep it as is'],
        answer: 1,
      },
      {
        text: 'Persuading the designer with recordings is influence without authority, so story 2 carries conflict and influence. Ambiguity is still empty, and stories 1 and 4 are near-duplicates.',
        question: 'What is the best change to the bank?',
        options: [
          'Retell story 4 as an ambiguity story',
          'Replace story 4 with a real ambiguity story',
          'Drop ambiguity; it is rarely asked',
          'Merge stories 1 and 4 into one longer story',
        ],
        answer: 1,
      },
      {
        text: 'Two flaky-deploy stories add nothing over one, so the slot is better spent on a real ambiguity story (for example, the time the candidate scoped a vague "make reports faster" request). Forcing story 4 into ambiguity would only work if it actually involved an unclear problem, and ambiguity is a very common question.',
      },
    ],
    hints: ['Tag first, then look for empty columns and duplicates.'],
    explanation: 'A matrix exposes both gaps and redundancy. Re-tagging honest stories fills some gaps; the rest need a new, real story in place of a duplicate.',
    skills: ['story-structure'],
  }),
  calibrateEx({
    slug: 'cal-story-choice',
    title: 'Score three story choices for a failure question',
    prompt: 'The question was **"Tell me about a time you failed."** Score each answer on whether the story fits the question and on reflection.',
    reviewOf: ref(M, 'coverage', 'write-story-bank'),
    dimensions: [
      { id: 'fit', label: 'Fits the question', anchors: [
        'Not a failure, or not the candidate\'s',
        'A failure, but mostly someone else\'s or with no real cost',
        'A real failure with a cost, partly theirs',
        'A real failure, clearly theirs, with stakes that fit the role',
      ] },
      dims('reflection')[0],
    ],
    samples: [
      {
        title: 'Answer A',
        text: 'I estimated a reporting feature at two weeks. It took five, because I had not looked at how messy the source data was. The sales team had promised it to a customer for a renewal and we had to tell them it was late. Now I spend half a day sampling the real data before I estimate anything that reads from it, and my last three estimates were within 20%.',
        scores: [3, 3],
        rationale: 'A real failure with a business cost, clearly the candidate\'s, and a habit with evidence.',
      },
      {
        title: 'Answer B',
        text: 'A big project I was on got cancelled after three months. We were building a new partner portal, about eight engineers across two teams, and we had already shipped the login flow and most of the dashboard. Then leadership changed strategy at the quarterly planning, moved the budget to the mobile app, and the whole thing was shelved. It was really disappointing for everyone. I learned that things outside your control can happen.',
        scores: [0, 1],
        rationale: 'The longest answer, and still not the candidate\'s failure (fit 0): a cancellation decided by leadership, told with plenty of detail, and a generic lesson.',
      },
      {
        title: 'Answer C',
        text: 'I pushed a config change that disabled logins for about ten minutes. I had tested it locally but not in staging. I rolled it back, wrote the incident summary, and I always deploy config to staging first now.',
        scores: [3, 2],
        rationale: 'A good, owned failure. The lesson is specific but there is no evidence it has held up since.',
      },
    ],
    hints: ['Fit asks: is this a failure, and is it theirs?'],
    explanation: 'Story choice decides most of a failure answer before a word of it is told. Answer B is the common trap: a disappointing event that was not the candidate\'s failure. Answers A and C both own something real; A also shows the change working.',
    skills: ['story-structure'],
  }),
  spotEx({
    slug: 'spot-bystander-story',
    format: 'pr-review',
    title: 'The story that cannot carry ownership',
    prompt: 'A candidate\'s story bank lists five stories, each tagged **ownership**. A friend doing a mock interview says one of them made them write *"unclear what the candidate did; sounds like they watched"*. Click that story.',
    code: text(
      '1. Noticed our backups had not run for 9 days; fixed the cron job and added an alert.',
      '2. Rewrote the slow tenant report myself after support escalated it twice.',
      '3. Was on the team when our principal engineer migrated us off the old queue.',
      '4. Volunteered to own the flaky end-to-end tests for a month; cut failures by 80%.',
      '5. Took over an abandoned feature branch and got it reviewed, merged and released.',
    ),
    bugLines: [3],
    hints: ['Which story has someone else as the subject of the main verb?'],
    explanation: 'In story 3 the principal engineer did the migration and the candidate "was on the team". It may be a fine story to mention in a project deep dive, but it cannot carry an ownership question. The other four each have the candidate as the one who acted.',
    skills: ['story-structure'],
  }),
  fillEx({
    slug: 'fill-story-card',
    mode: 'text',
    prompt: 'Complete the advice about what to keep for each story.',
    template: 'For each story, keep a short ___ with a one-line headline, two or three numbers, your key decision and its ___, and what you would change. Memorise that, not a word-for-word ___.',
    blanks: [['card', 'story card'], ['reason', 'reasoning', 'why'], ['script']],
    hints: ['The last word is what collapses under unexpected follow-ups.'],
    explanation: 'A card holds the facts you must not fumble (numbers, decisions, reasons) and leaves the wording free, so you can adapt to the question and to follow-ups.',
  }),
  writtenEx({
    slug: 'write-story-bank',
    title: 'Build your story bank',
    difficulty: 3,
    prompt: 'Build your own story bank. List **six** stories, each as a one-line headline with its year, and tag each with the competencies it can honestly carry (ownership, conflict, failure, ambiguity, influence, growing others). Then write a short gap analysis: which competency is thinnest, and what you will do about it.\n\nSelf-assessed: tick an item only if your list shows it. If your experience is short, a smaller honest bank with stated gaps is a better answer than six inflated stories.',
    starter: 'Stories (headline, year, tags):\n1.\n2.\n3.\n4.\n5.\n6.\n\nGap analysis:\n',
    solution: 'Stories:\n1. Found backups had not run for 9 days; fixed the job and added an alert (2024). Ownership, failure (I had reviewed the change that broke it).\n2. Proposed and led moving our tenant id from a string to a UUID across 14 tables (2024). Ambiguity, influence, ownership.\n3. Disagreed with a designer about a multi-step form; settled it with session recordings (2023). Conflict, influence.\n4. My config change disabled logins for 10 minutes; rolled back, wrote the incident note, added a staging gate (2025). Failure, ownership.\n5. Paired weekly with a new hire for two months; she shipped her first feature alone in week 6 (2025). Growing others.\n6. Scoped a vague "make reports faster" request by measuring which three reports caused 80% of the wait (2025). Ambiguity, ownership.\n\nGap analysis: Ownership is covered four times and ambiguity twice. Influence relies on stories 2 and 3, which is enough. Growing others relies on one story, so a second mentoring question would leave me repeating it. I will turn the code-review guide I wrote last quarter into a second growing-others story, since two teammates told me it changed how they review. Conflict also has only story 3, so I will prepare story 2\'s disagreement with the data team as a backup conflict angle.',
    rubric: [
      { id: 'mid-six-real', label: 'Mid bar: lists up to six real stories with years, and each has you as the one acting.' },
      { id: 'mid-honest-tags', label: 'Mid bar: tags are honest: a story is tagged failure only if part of the failure was yours.' },
      { id: 'mid-gap-named', label: 'Mid bar: the gap analysis names the thinnest competency from the tags, not from a guess.' },
      { id: 'mid-gap-plan', label: 'Mid bar: the plan fills the gap with a real story or a re-tag that the story supports.' },
      { id: 'senior-scope-mix', label: 'Senior bar: at least two stories show scope beyond your own tasks (cross-team work, setting direction, growing others).' },
      { id: 'senior-redundancy', label: 'Senior bar: notes redundancy (near-duplicate stories) as well as gaps.' },
    ],
    hints: ['Write the six headlines first, then tag them, then look at the columns.', 'A tag must survive the question "what did you do in it?"'],
    explanation: 'The bank is the single most useful piece of preparation for behavioral rounds: it turns every question into a lookup. Honest tags matter more than coverage, because a story that is stretched to fit a competency shows under the first follow-up.',
    skills: ['story-structure', 'senior-signals'],
  }),
  flashcard({
    slug: 'card-keep-criteria',
    front: 'What five properties make a story worth keeping in your bank?',
    back: 'Recent (last two or three years), yours (you made decisions), real stakes, scope at your target level, and varied (not all from one project).',
    explanation: 'Each property answers a likely follow-up: "when was this?", "what did you do?", "why did it matter?", "how big was it?", and, across stories, "is there anything else?".',
  }),
]);

export default module_(M, 'Building a Story Bank', [starCar, coverage]);
