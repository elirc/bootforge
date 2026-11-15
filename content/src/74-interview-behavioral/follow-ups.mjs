import { lesson, module_, quiz, flashcard, fillEx, spotEx, matchEx, stepsEx, parsonsEx, writtenEx } from '../_lib.mjs';
import { calibrateEx, interviewEx, reviewEx, typedFlashcard } from '../_formats.mjs';
import { ref, text, transcript, dims, ANSWER_CATEGORIES } from './_local.mjs';

const M = 'follow-ups';

// ---------- Lesson 1: drill-downs and pushback ----------

const drillDowns = lesson('drill-downs', 'Drill-Downs, Pushback and "What Would Your Manager Say?"', `
## The follow-up is where the score moves

Your first telling sets a baseline. The follow-ups decide the score, because they are where the interviewer **verifies** (did it happen, and was it you?), **deepens** (how exactly, and why?) and **stresses** (does the story hold under pushback?). Prepared stories that collapse at the second question score lower than plain stories that hold up.

### The common follow-ups, and what each checks

| Follow-up | What it checks |
|---|---|
| "What did you do, specifically?" | Your part, separate from the team's |
| "Why that approach?" | Whether there was a reasoned decision |
| "How did you know it worked?" | Whether the result is real and measured |
| "What would the other person say?" | Whether you understood the other side |
| "What would your manager say about you?" | Self-awareness and consistency with what you claimed |
| "What would you do differently?" | Reflection |
| "What happened next?" | Whether the outcome lasted |

### Pushback

Sometimes the interviewer challenges the story: *"That sounds like your lead's decision, not yours."* This is a test of candor, not an accusation. If it is true, say so and state your real part: *"The lead made the final call. My part was the benchmark that changed her mind."* If it is not true, correct it calmly with a specific fact. Do not inflate your role to win the exchange; the next question will test it.

### "What would your manager say?"

Answer with a real strength backed by something your manager actually said or did (a review comment, a project they gave you), and a real growth area with what you are doing about it. It must be consistent with the rest of your interview: if you said you love mentoring and your manager would "say I keep to myself", the interviewer will notice.

### When you do not remember

Say so, then give what you do know: *"I don't remember the exact number. It was roughly halved; we tracked it on the support dashboard."* Never fill the gap with an invented detail.

### Worked example: four turns

~~~text
Q  You said you led the migration. What did you do, specifically?
A  I wrote the plan, built the backfill script and ran the cutover.
   Two teammates did the read-path changes.
Q  Why a backfill script rather than dual writes?
A  Dual writes meant changing six services; the backfill touched
   one. The cost was a 20-minute read-only window, which we did at
   2 a.m. with support warned.
Q  How did you know it worked?
A  Row counts and checksums matched per tenant, and error rates
   stayed flat for a week afterwards.
Q  What would you do differently?
A  I would rehearse on a full-size copy. The staging copy was a
   tenth of the size, so the window ran 8 minutes over.
~~~

Each answer is short, specific and leaves something for the next question. The last answer admits a real miss, with its cause.

### Common mistakes

- Treating the second question as a cue to retell the story from the beginning.
- Upgrading your role under pushback.
- Answering "what would your manager say?" with only praise.
- Inventing a detail to avoid saying "I don't remember".
- Long answers to short questions. A follow-up deserves 15-30 seconds, not two minutes.
`, [
  quiz({
    slug: 'quiz-followup-purpose',
    prompt: 'The interviewer asks *"How did you know it worked?"* What is this follow-up mainly checking?',
    options: [
      'Whether you remember the names of the tools that were used',
      'Whether the result is real and was measured somehow',
      'Whether your manager approved the change before it shipped',
      'Whether you can tell the whole story again more concisely',
    ],
    answer: 1,
    hints: ['Look at the table of follow-ups and what each checks.'],
    explanation: '"How did you know it worked?" verifies the result: what you measured or observed, and how. An answer like "error rates stayed flat for a week, from the dashboard" turns a claimed result into evidence.',
    skills: ['behavioral-signals'],
  }),
  quiz({
    slug: 'quiz-manager-say',
    prompt: 'Which answer to *"What would your manager say is your biggest area to grow?"* is strongest?',
    options: [
      'She would say I work too hard and need to take more breaks sometimes.',
      'She said I hold reviews too long; I now set a one-day limit, and it holds.',
      'She would probably say nothing, since we get along really well overall.',
      'She would say I could be more strategic, like most engineers, I suppose.',
    ],
    answer: 1,
    hints: ['A real growth area, something the manager actually said, and what you did about it.'],
    explanation: 'The second answer quotes real feedback, names a concrete behaviour and shows a change that is working. "Works too hard" is a humble-brag, "nothing" dodges the question, and "more strategic, like most engineers" is generic.',
    skills: ['behavioral-signals'],
  }),
  matchEx({
    slug: 'match-followup-probe',
    prompt: 'Match each follow-up question to what it mainly checks.',
    pairs: [
      ['"What did you do, specifically?"', 'Your part, apart from the team'],
      ['"Why that approach and not another?"', 'Whether a decision was reasoned'],
      ['"What would the other person say?"', 'Whether you understood their side'],
      ['"What would you do differently?"', 'Reflection on your own work'],
      ['"What happened after that?"', 'Whether the outcome lasted'],
    ],
    hints: ['Each question targets one gap a first telling often leaves.'],
    explanation: 'Knowing what each follow-up checks lets you answer the real question in one or two sentences instead of retelling the story.',
  }),
  interviewEx({
    slug: 'int-pushback-credit',
    title: 'Mock round: "That sounds like your lead\'s decision"',
    prompt: 'You told a story about changing a caching plan. The truth: your lead made the final call, after you built a benchmark that showed the cache would serve stale prices for up to 10 minutes. The interviewer pushes on your role.',
    dimensions: [['candor', 'Candor', 2], ['ownership', 'Ownership', 1]],
    threshold: 5,
    nodes: {
      opening: { text: 'It sounds like your lead made that decision, not you. Is that fair?', responses: [
        { text: 'Yes, she made the call. My part was the benchmark that changed her mind.', next: 'bench', scores: { candor: 2, ownership: 1 } },
        { text: 'No, it was really my decision; she just signed off on what I proposed.', next: 'probe', scores: { candor: -2 } },
        { text: 'It was more of a team decision, so it is hard to say who decided, really.', next: 'vague', scores: { ownership: -1 } },
      ] },
      probe: { text: 'So if I asked her, she would say you decided?', responses: [
        { text: 'No, to be accurate she decided. I built the benchmark that informed it.', next: 'bench', scores: { candor: 4, ownership: 1 } },
        { text: 'Yes, I think she would say that, we always worked very closely together.', next: 'end', scores: { candor: -1 } },
        { text: 'She might say she decided, but in practice it was mostly my own call.', next: 'end', scores: { candor: -2 } },
      ] },
      vague: { text: 'Try again: what was your specific part in that decision?', responses: [
        { text: 'I built a benchmark showing prices could be stale for up to ten minutes.', next: 'bench', scores: { ownership: 2, candor: 2 } },
        { text: 'I took part in the discussions and gave my opinion when it was relevant.', next: 'end', scores: { ownership: -1 } },
        { text: 'I supported the outcome and helped the team implement what was decided.', next: 'end', scores: { ownership: 0 } },
      ] },
      bench: { text: 'What did the benchmark show, and why did it change her mind?', responses: [
        { text: 'Stale prices for up to 10 min, and finance needs exact prices at checkout.', next: 'next', scores: { ownership: 2 } },
        { text: 'That the cache was a bad idea overall, which she accepted fairly quickly.', next: 'next', scores: { ownership: -1 } },
        { text: 'A lot of numbers, honestly; I do not remember the details of it any more.', next: 'next', scores: { candor: 0 } },
      ] },
      next: { text: 'What happened next?', responses: [
        { text: 'We cached everything except prices; page load still fell from 2 s to 600 ms.', scores: { ownership: 1 } },
        { text: 'The project moved on and I did not really follow up on it after that.', scores: { ownership: -1 } },
        { text: 'It went well, and everybody was happy with how it all ended up in the end.', scores: { ownership: 0 } },
      ] },
      end: { text: 'Thanks. Let us move on.' },
    },
    hints: ['The interviewer is testing candor: agree with what is true, then state your part.', 'If you overstated, correct it in one sentence.'],
    explanation: 'Agreeing that the lead decided costs nothing and makes your part (the benchmark) credible. Inflating your role leads to a direct check ("so she would say you decided?") that is hard to survive without correcting yourself. The strongest walk ends with the specific finding and a result that shows the decision was right.',
    skills: ['behavioral-signals'],
  }),
  calibrateEx({
    slug: 'cal-pushback-replies',
    title: 'Score three replies to pushback',
    prompt: 'Each candidate told a story about "leading" an on-call rotation change. The interviewer replied: **"It sounds like your manager set that up, not you."** Score each reply on candor and ownership.',
    reviewOf: ref(M, 'drill-downs', 'int-pushback-credit'),
    dimensions: dims('candor', 'ownership'),
    samples: [
      {
        title: 'Reply A',
        text: 'No, I really drove the whole thing. My manager was not very involved in it at all.',
        scores: [1, 1],
        rationale: 'Possibly true, but it offers no fact to check and dismisses the manager; the next question will test it.',
      },
      {
        title: 'Reply B',
        text: 'He approved it and announced it. I wrote the proposal after tracking 40 pages a month going to two people, ran the trial for a month, and wrote the runbook the rotation still uses.',
        scores: [3, 3],
        rationale: 'Grants what the manager did, then gives specific, checkable actions that were the candidate\'s.',
      },
      {
        title: 'Reply C',
        text: 'Yes, that is fair, he did most of it. I mostly just followed along with the plan.',
        scores: [2, 0],
        rationale: 'Candid, but it folds completely and leaves nothing to credit, even if the candidate did contribute.',
      },
    ],
    hints: ['Candor and ownership are separate: a reply can be honest and still give nothing.'],
    explanation: 'Pushback is answered best with a precise split of credit: what the other person did, then what you did, with facts. Reply A defends without evidence, Reply C gives up, and Reply B does both jobs.',
    skills: ['behavioral-signals'],
  }),
  stepsEx({
    slug: 'worked-drilldown',
    title: 'Worked example: answering a drill-down in 20 seconds',
    prompt: 'A candidate is asked a follow-up. Shape the answer step by step.',
    steps: [
      {
        text: 'The story was about speeding up a slow report. The interviewer asks: *"Why did you add a summary table rather than an index?"* The candidate starts: *"So, to go back to the beginning, the report was..."*',
        question: 'What is wrong with that start?',
        options: [
          'It restarts the story instead of answering the question',
          'It is too short to show enough technical depth here',
          'It should have started with the result of the change',
          'It should have asked the interviewer to repeat it',
        ],
        answer: 0,
      },
      {
        text: 'A follow-up deserves a direct answer. The candidate tries again: *"An index helped, but the report aggregated two million rows per tenant, so it still took eight seconds."*',
        question: 'What should the next sentence add?',
        options: [
          'The cost of the summary table and why it was acceptable',
          'Which database version they happened to be using then',
          'An offer to draw the full schema on the whiteboard now',
          'A general point about why indexes are useful in practice',
        ],
        answer: 0,
      },
      {
        text: '*"The summary table is refreshed every hour, so the report can be up to an hour stale; finance said that was fine because they run it daily."* Two sentences, about 15 seconds: the reason the alternative failed, and the cost accepted. Then the candidate stops and lets the interviewer pick the next thread.',
      },
    ],
    hints: ['Answer the question first, then add the trade-off, then stop.'],
    explanation: 'A drill-down answer is short: the direct reason, the trade-off, and a stop. Restarting the story wastes the interviewer\'s time and hides the answer they asked for.',
    skills: ['behavioral-signals'],
  }),
  flashcard({
    slug: 'card-dont-remember',
    front: 'An interviewer asks for a detail you do not remember. What should you say?',
    back: 'Say you do not remember the exact detail, then give what you do know and how it was tracked ("roughly halved, on the support dashboard"). Never invent a detail.',
    explanation: 'A made-up detail tends to fall apart at the next question and taints the rest of the story. An honest "I don\'t remember, but..." keeps your credibility.',
  }),
  spotEx({
    slug: 'spot-inflated-reply',
    format: 'pr-review',
    title: 'The reply that will not survive the next question',
    prompt: 'A candidate answered five follow-ups about a database migration. In the debrief the interviewer notes: *"Overstated their role in one answer; could not explain the part they claimed."* Click that answer.',
    code: text(
      'Q1 What did you do? A: I wrote the backfill script and ran the cutover for our region.',
      'Q2 Why a backfill? A: Dual writes would have meant changing six services; this touched one.',
      'Q3 Who designed the new schema? A: I designed the whole schema myself, every table.',
      'Q4 How did you verify it? A: Per-tenant row counts and checksums, plus a week of error rates.',
      'Q5 What would you change? A: Rehearse on a full-size copy; the window ran 8 minutes over.',
    ),
    bugLines: [3],
    hints: ['Which answer is a broad claim with no detail behind it?'],
    explanation: 'Q3 is a sweeping claim ("the whole schema myself, every table") with nothing specific, in a story where the candidate\'s real part was the backfill and the cutover. The other answers are specific and modest. If someone else designed the schema, say so: "Our architect designed it; I reviewed the indexes for the backfill."',
    skills: ['behavioral-signals'],
  }),
  calibrateEx({
    slug: 'cal-manager-say',
    title: 'Score three "what would your manager say?" answers',
    difficulty: 1,
    prompt: 'The question was **"What would your manager say you most need to improve?"** Score each answer on candor and reflection.',
    dimensions: dims('candor', 'reflection'),
    samples: [
      {
        title: 'Answer A',
        text: 'In my last review he said I take on too much myself instead of delegating to the juniors. I now pick one task a sprint to hand off with a short brief, and two of those were shipped by the juniors on their own.',
        scores: [3, 3],
        rationale: 'Real feedback, a concrete behaviour change and evidence it is working.',
      },
      {
        title: 'Answer B',
        text: 'That is a good question. We have a really good relationship, so he does not really give me much negative feedback, but if I had to guess, he would probably say I need to communicate more. Then again, everyone can always communicate more, I think, especially on a remote team where so much of the work happens in chat and documents.',
        scores: [1, 0],
        rationale: 'The longest answer and still vague and generic: a guess instead of real feedback, with no change described.',
      },
      {
        title: 'Answer C',
        text: 'He has told me I should speak up earlier in design reviews, because I tend to raise concerns after the meeting. I am trying to do that more.',
        scores: [3, 1],
        rationale: 'Specific, honest feedback, but "trying to do that more" shows no concrete change yet.',
      },
    ],
    hints: ['Candor is about how real and specific the feedback is; reflection is about what changed.'],
    explanation: 'The strongest answers quote real feedback and show a concrete change with results. Answer C is honest and specific but stops before the change, which is the part that shows growth.',
    skills: ['behavioral-signals'],
  }),
  writtenEx({
    slug: 'write-followup-prep',
    title: 'Prepare the follow-ups for one story',
    difficulty: 2,
    prompt: 'Take one story from your bank. Write its two-sentence headline version, then a 1-2 sentence answer to each of these follow-ups: (1) What did you do, specifically? (2) Why that approach? (3) How did you know it worked? (4) What would the other people involved say? (5) What would you do differently?\n\nSelf-assessed. Where you do not remember a detail, write what you do know rather than inventing one.',
    starter: 'Headline:\n\n1. What did you do?\n2. Why that approach?\n3. How did you know it worked?\n4. What would the others say?\n5. What would you do differently?\n',
    solution: 'Headline: I stopped duplicate charges in our checkout by making the payment webhook handler idempotent. Duplicates went from about 5 a week to none.\n\n1. What did you do? I traced the duplicates to the provider retrying webhooks, then stored each event id in a table with a unique constraint and skipped any repeat.\n2. Why that approach? The provider documents that it retries, so we could not stop retries; deduping on its event id was the one change that covered every retry path.\n3. How did you know it worked? Duplicate charges went from about five a week to zero for the next three months, from the finance reconciliation report.\n4. What would the others say? Our finance lead would say it ended a weekly manual refund job. A teammate might say I should have added the alert earlier: we found the issue from customer complaints, not monitoring.\n5. What would you do differently? I would add an alert on duplicate event ids from day one; I have done that on two integrations since.',
    rubric: [
      { id: 'mid-short-answers', label: 'Mid bar: each follow-up answer is one or two sentences and answers the question asked, without retelling the story.' },
      { id: 'mid-specific-part', label: 'Mid bar: answer 1 names your own actions and does not overclaim the team\'s.' },
      { id: 'mid-measured', label: 'Mid bar: answer 3 says what was measured or observed, and where it came from.' },
      { id: 'mid-no-invention', label: 'Mid bar: any detail you are unsure of is marked as approximate rather than invented.' },
      { id: 'senior-other-side', label: 'Senior bar: answer 4 includes a fair criticism someone else could make of your work.' },
    ],
    hints: ['If an answer needs more than two sentences, you are probably retelling.', 'Answer 4 is strongest when it includes something less flattering.'],
    explanation: 'Most of a behavioral score comes from follow-ups, and they are predictable. Preparing short, honest answers to the five common ones for each story is the most efficient practice there is.',
    skills: ['behavioral-signals'],
  }),
]);

// ---------- Lesson 2: failure and conflict follow-ups ----------

const failureConflict = lesson('failure-and-conflict', 'Failure and Conflict Follow-Ups', `
## The two questions people most often dodge

Failure and conflict questions make candidates nervous, so they are where answers most often go wrong: fake failures, conflicts with no disagreement in them, and blame. They are also where a calm, honest answer stands out most.

### A failure answer in five parts

1. **What happened**, with the cost: who was affected and how much.
2. **Your part in it**, stated plainly. Not the whole cause, but your share.
3. **The immediate fix**: what you did in the moment.
4. **The systemic change**: what you changed so it cannot happen the same way again (a test, a check, a process).
5. **Evidence it worked**: it has not recurred, or the check has caught something since.

Expect these follow-ups: *"Whose fault was it?"* (answer: yours and the system's, without blaming individuals), *"How did your manager react?"*, *"Has anything like it happened since?"*, *"What would you do differently?"*.

### A conflict answer

Pick a disagreement about **substance** (a design, a priority, an estimate), not personality. Show:

- the other person's position **and their reason**, stated fairly;
- what you did to resolve it: asked about their concern, gathered data, built a prototype, proposed an experiment, or escalated cleanly with both options written down;
- how it ended, including if you lost: **disagree and commit** means you argued your case, the decision went the other way, and you then supported it fully;
- the working relationship afterwards.

### Worked example: a failure story

~~~text
What happened  My migration added an index to the orders table at
               2 p.m. It locked writes for four minutes; about 300
               checkouts failed.
My part        I tested on staging, which had 1% of production's
               rows, and did not check how the index would be built.
Fix            I cancelled the migration within two minutes of the
               alert; the remaining failures were in-flight requests.
Change         I added a CI check that rejects index creation on
               large tables unless it is built concurrently, and a
               runbook step to run schema changes off-peak.
Evidence       The check has blocked two risky migrations since,
               one of them a teammate's.
~~~

Line by line: the cost is concrete (300 checkouts). "My part" is specific and does not blame staging or the reviewer. The change is systemic, not "I will be more careful". The evidence shows the change mattered.

### Common mistakes

- A "failure" that was really a success, or someone else's fault.
- "I learned to be more careful": not a change anyone can check.
- In conflict stories, describing the other person as unreasonable without stating their reason.
- A conflict that is really just a misunderstanding cleared up in one message.
- Claiming you always win disagreements. Interviewers want to see that you can also lose well.
`, [
  quiz({
    slug: 'quiz-whose-fault',
    prompt: 'After your failure story the interviewer asks *"So whose fault was it?"* What is the best answer?',
    options: [
      'Mostly the reviewer who approved my change without testing it',
      'Mine for skipping a check, and the process for not requiring it',
      'Nobody\'s, really; these things happen in every big system',
      'The staging environment, which did not match production at all',
    ],
    answer: 1,
    hints: ['Own your part; describe the rest as a gap in the system, not a person.'],
    explanation: 'Owning your share and naming the process gap is both honest and blameless. Pointing at the reviewer or staging shifts responsibility, and "nobody\'s" sounds like you have not reflected on it at all.',
    skills: ['behavioral-signals'],
  }),
  quiz({
    slug: 'quiz-disagree-commit',
    prompt: 'You argued against a design, your lead chose it anyway, and it shipped. Which ending to the story best shows **disagree and commit**?',
    options: [
      'I said I disagreed but let them build it themselves, to be fair to them',
      'I built it as decided and added the metric we had argued about',
      'I kept raising my concerns in every standup until it was released',
      'I quietly built it my way, since I was the one implementing it',
    ],
    answer: 1,
    hints: ['Commit means supporting the decision in what you do, not only in what you say.'],
    explanation: 'Building it as decided, and adding the metric that would settle the argument, is committing fully while keeping the question measurable. Stepping back, relitigating every day, and quietly doing it your way all fail the "commit" half.',
    skills: ['behavioral-signals'],
  }),
  calibrateEx({
    slug: 'cal-failure-stories',
    title: 'Score three failure stories',
    prompt: 'The question was **"Tell me about a time you made a mistake that affected users."** Score each answer.',
    reviewOf: ref(M, 'failure-and-conflict', 'int-failure-followups'),
    dimensions: dims('ownership', 'reflection', 'impact'),
    samples: [
      {
        title: 'Answer A',
        text: 'There was an outage after a big release I was part of. It was a stressful week anyway, because we were migrating to a new cloud account and half the team was out. The infra team had misconfigured something in the load balancer, and our service went down for a while on the Friday evening. A lot of people were pulled in, there were several long calls, and in the end it came back. We wrote a postmortem and things improved after that.',
        scores: [0, 1, 1],
        rationale: 'The longest story, and not the candidate\'s mistake: vague cost, plenty of atmosphere, and "things improved" is not a change anyone can check.',
      },
      {
        title: 'Answer B',
        text: 'I shipped a timezone change that showed some bookings on the wrong day for users in Australia, about 1,200 bookings over a weekend. I had tested only with UTC fixtures. I fixed it on Monday morning and we emailed the affected users. Since then I test date code with at least one positive and one negative UTC offset, and I added an Australian timezone to our test matrix; it caught a similar bug last month.',
        scores: [3, 3, 3],
        rationale: 'Clear cost, a specific personal cause, a systemic change and evidence it worked.',
      },
      {
        title: 'Answer C',
        text: 'I deleted a feature flag I thought was unused, and it turned off discounts for a partner for about an hour. I restored it right away and apologised to the partner manager. I learned to be more careful with flags.',
        scores: [3, 1, 2],
        rationale: 'Owned and concrete, but "be more careful" is not a systemic change.',
      }
    ],
    hints: ['Reflection asks: what changed, and can anyone check it?'],
    explanation: 'Answer C is common: an honest mistake with a weak lesson. The upgrade is a check (for example, a flag-usage search before deletion) instead of a resolution to be careful. Answer A is not a personal mistake at all, however much detail surrounds it. Answer B shows the full shape: a specific cause, a change anyone can check, and evidence it worked.',
    skills: ['behavioral-signals'],
  }),
  interviewEx({
    slug: 'int-failure-followups',
    title: 'Mock round: failure follow-ups',
    prompt: 'You told the story of a migration that locked the orders table for four minutes at 2 p.m. and failed about 300 checkouts. The interviewer follows up.',
    dimensions: [['ownership', 'Ownership', 1], ['reflection', 'Reflection', 2], ['candor', 'Candor', 1]],
    threshold: 6,
    nodes: {
      opening: { text: 'Whose fault was it?', responses: [
        { text: 'Mine: I ran it at peak without checking how the index was built.', next: 'manager', scores: { ownership: 2, candor: 1 } },
        { text: 'Partly the reviewer\'s, who approved it, and partly staging\'s size.', next: 'blame', scores: { ownership: -1 } },
        { text: 'Nobody\'s, really. These things happen in any growing system.', next: 'blame', scores: { ownership: -1, reflection: -1 } },
      ] },
      blame: { text: 'Was there nothing you could have done differently yourself?', responses: [
        { text: 'There was: I could have checked how the index would be built first.', next: 'manager', scores: { ownership: 1, candor: 1 } },
        { text: 'Not really, I followed the process that the team had at the time.', next: 'end', scores: { ownership: -1 } },
        { text: 'Maybe be more careful, but it is hard to catch everything in a review.', next: 'change', scores: { reflection: -1 } },
      ] },
      manager: { text: 'How did your manager react?', responses: [
        { text: 'She asked for a short write-up; I led the review and shared it widely.', next: 'change', scores: { ownership: 1 } },
        { text: 'She was annoyed, honestly, but she got over it within a day or so.', next: 'change', scores: { candor: 0 } },
        { text: 'She was fine about it; mistakes are normal and nobody minded at all.', next: 'change', scores: { reflection: -1 } },
      ] },
      change: { text: 'What did you change so it would not happen again?', responses: [
        { text: 'A CI check that rejects non-concurrent index builds on big tables.', next: 'since', scores: { reflection: 2 } },
        { text: 'I am now a lot more careful whenever I write any migrations at all.', next: 'since', scores: { reflection: 0 } },
        { text: 'We asked the infra team to make the staging database bigger for us.', next: 'since', scores: { reflection: 0 } },
      ] },
      since: { text: 'Has anything like it happened since?', responses: [
        { text: 'No; the check has blocked two risky migrations, one of them mine.', scores: { reflection: 2, candor: 1 } },
        { text: 'Not that I know of, but I moved teams soon after, so I am not sure.', scores: { candor: 1 } },
        { text: 'No, never. Our migrations have been completely perfect since then.', scores: { candor: -1 } },
      ] },
      end: { text: 'Okay, let us move on to something else.' },
    },
    hints: ['Own your part first; the rest of the questions build on it.', 'A systemic change beats "being more careful".'],
    explanation: 'The strongest walk owns the cause in the first sentence, describes a constructive response to the manager, names a systemic change (a CI check) and gives evidence it worked, including that it caught the candidate\'s own later mistake. Blaming the reviewer can be recovered from, but only by owning your part when asked again.',
    skills: ['behavioral-signals'],
  }),
  reviewEx({
    slug: 'review-conflict-transcript',
    title: 'Review a conflict answer',
    prompt: 'The question was **"Tell me about a disagreement with a colleague."** Flag every line an interviewer would note as a concern, with its category.',
    diff: transcript(
      'Our designer, Lena, wanted a five-step signup wizard; I wanted a single page.',
      'She was worried that one long page would overwhelm new users.',
      'Frankly she did not understand how forms work on the web.',
      'I would usually suggest an A/B test in this kind of situation.',
      'I built both versions behind a flag and we tested them for two weeks.',
      'The single page converted 9% better, but the wizard had fewer abandoned payment steps.',
      'We kept the single page and moved the payment step into its own screen, which Lena proposed.',
      'Lena and I have paired on every signup change since then.',
    ),
    categories: ANSWER_CATEGORIES,
    issues: [
      { find: 'did not understand how forms work', category: 'blame', note: 'Disparages the colleague, right after stating her reason fairly.' },
      { find: 'I would usually suggest', category: 'hypothetical', note: 'Says what they would do, then line 5 shows what they did: cut line 4.' },
    ],
    hints: ['Two lines need a comment: one about tone, one about tense.'],
    explanation: 'The rest of the answer is strong: Lena\'s reason is stated fairly, the resolution is an experiment, the result is mixed and honestly reported, the outcome uses her idea, and the relationship lasted. One contemptuous line and one hypothetical line are the only problems, and both can simply be cut.',
    skills: ['behavioral-signals'],
  }),
  stepsEx({
    slug: 'worked-conflict-story',
    title: 'Worked example: building a conflict story',
    prompt: 'Turn a disagreement about an estimate into a strong conflict answer.',
    steps: [
      {
        text: 'The raw memory: *"My PM wanted the reporting feature in two weeks and I said it would take six. She was being unrealistic."*',
        question: 'What must the story add first?',
        options: [
          'The PM\'s reason for wanting two weeks',
          'More detail on why her plan was unrealistic',
          'The name of the reporting library used',
          'How long the candidate had worked there',
        ],
        answer: 0,
      },
      {
        text: 'Her reason: a customer renewal depended on having *some* reporting by the end of the month. Stating it fairly changes the story from "she was unrealistic" to two reasonable people with different constraints.',
        question: 'What is the strongest resolution the candidate could have proposed?',
        options: [
          'Insisting on six weeks and escalating to the director',
          'A smaller first slice in two weeks, the rest after',
          'Agreeing to two weeks and working the weekends',
          'Letting the PM decide and staying out of it all',
        ],
        answer: 1,
      },
      {
        text: '*"I listed what the customer actually used, found that three of the twelve reports covered their renewal, and proposed shipping those three in two weeks and the rest by week six."* The candidate resolved the disagreement by changing the problem, not by winning it.',
        question: 'What should the ending include?',
        options: [
          'The outcome and the working relationship after',
          'An admission that the PM had been wrong all along',
          'A list of every report that shipped in week six',
          'A general lesson about how all estimates are hard',
        ],
        answer: 0,
      },
      {
        text: 'Ending: *"The three reports shipped on day 12 and the customer renewed. The PM now brings me into scoping before she gives customers dates."* The conflict answer shows the other side\'s reason, a creative resolution, a result and a better working relationship.',
      },
    ],
    hints: ['A conflict story starts with the other person\'s reason, stated fairly.'],
    explanation: 'Fair framing of the other side, a resolution that served both constraints, a measured outcome and an improved relationship are the four things interviewers look for in a conflict answer.',
    skills: ['behavioral-signals'],
  }),
  parsonsEx({
    slug: 'parsons-failure-story',
    title: 'A failure story in five parts',
    prompt: 'Arrange the sentences into a failure answer: what happened, your part, the immediate fix, the systemic change, the evidence. Leave out the sentence that does not belong.',
    lines: [
      'A cleanup job I wrote deleted 2,000 draft invoices that customers still needed.',
      'I had matched drafts by age alone and never checked whether anyone had edited them recently.',
      'I restored them from the previous night\'s backup within three hours and told the affected accounts.',
      'After that restore, I changed the job to skip drafts edited in the last 90 days and to log every deletion.',
      'Those deletion logs later showed the new rule would have spared all 2,000, and nothing similar has happened since.',
    ],
    distractors: ['To be fair, nobody had told me drafts could stay open that long.'],
    hints: ['"After that restore" and "Those deletion logs" each point back to the line before.'],
    explanation: 'The connectives fix the order: the event, the candidate\'s cause, the restore, the change "after that restore", then the logs the change introduced. The distractor is the soft blame that weakens failure answers.',
  }),
  typedFlashcard({
    slug: 'card-disagree-commit',
    front: 'You argued your case, the decision went the other way, and you then supported it fully. Complete the phrase: "disagree and ___".',
    back: '**Commit**: you supported the decision in what you did, not only in what you said.',
    accept: ['commit', 'disagree and commit'],
    explanation: 'Interviewers ask for a disagreement you lost because "disagree and commit" shows you can raise concerns without blocking a team once a decision is made.',
  }),
  fillEx({
    slug: 'fill-failure-parts',
    mode: 'text',
    prompt: 'Complete the five parts of a failure answer.',
    template: 'What happened and its cost; your ___ in it; the immediate fix; the ___ change so it cannot happen the same way; and ___ that the change worked.',
    blanks: [['part', 'share', 'role'], ['systemic', 'lasting', 'process', 'permanent'], ['evidence', 'proof']],
    hints: ['The second blank is the opposite of "I will be more careful".'],
    explanation: 'The systemic change and its evidence are what separate a reflective failure answer from an apology.',
  }),
  writtenEx({
    slug: 'write-failure-story',
    title: 'Write your failure story',
    difficulty: 2,
    prompt: 'Write a failure story from your own work in the five parts: what happened (with the cost), your part, the immediate fix, the systemic change, and the evidence it worked. Then write your one-sentence answer to "Whose fault was it?". 200-300 words.\n\nSelf-assessed. Choose a real failure with a real cost; a small honest one is better than a dramatic one that was not yours.',
    starter: 'What happened:\n\nMy part:\n\nImmediate fix:\n\nSystemic change:\n\nEvidence:\n\nWhose fault was it?\n',
    solution: 'What happened: I released a change to our invoice emails that sent about 400 customers their invoice twice, and finance had to answer the confused replies for two days.\n\nMy part: I changed the email job to retry on any error, but the provider sometimes returned an error after it had already sent the email. I had not checked what the provider\'s errors meant.\n\nImmediate fix: I paused the job within an hour of the first reply, sent a short apology email that finance approved, and turned retries off until I had a fix.\n\nSystemic change: I added an idempotency key per invoice email, which the provider supports, so a retry can never send twice. I also added a check to our code review template: "What happens if this runs twice?".\n\nEvidence: There have been no duplicate invoice emails in the six months since, and the review question has caught two similar retry bugs in other people\'s changes.\n\nWhose fault was it? Mine, for retrying without understanding the provider\'s errors, and our process\'s, for having no habit of asking what happens when something runs twice.',
    rubric: [
      { id: 'mid-real-cost', label: 'Mid bar: the failure had a real cost to users or the business, stated concretely.' },
      { id: 'mid-own-part', label: 'Mid bar: "my part" names your specific mistake without shifting it to others.' },
      { id: 'mid-systemic', label: 'Mid bar: the change is systemic (a check, a test, a process), not "be more careful".' },
      { id: 'mid-fault-answer', label: 'Mid bar: the "whose fault" answer owns your share and names any process gap without blaming a person.' },
      { id: 'senior-evidence-spread', label: 'Senior bar: the evidence shows the change working, including beyond your own work.' },
    ],
    hints: ['Write "my part" before anything else; if it is empty, pick another story.', 'Ask of the change: could someone else check that it exists?'],
    explanation: 'A failure answer is scored on ownership and on reflection that changed something. The systemic change plus its evidence is what interviewers remember, and the blameless "whose fault" answer is the follow-up you will almost always get.',
    skills: ['behavioral-signals'],
  }),
]);

export default module_(M, 'Follow-Up Drills', [drillDowns, failureConflict]);
