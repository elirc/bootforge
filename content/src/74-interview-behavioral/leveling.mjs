import { lesson, module_, quiz, fillEx, spotEx, matchEx, stepsEx, parsonsEx, writtenEx } from '../_lib.mjs';
import { calibrateEx, interviewEx, reviewEx, typedFlashcard } from '../_formats.mjs';
import { ref, text, transcript, dims, ANSWER_CATEGORIES } from './_local.mjs';

const M = 'leveling';

// ---------- Lesson 1: scope, ambiguity and impact by level ----------

const scopeImpact = lesson('scope-and-impact', 'Scope, Ambiguity and Impact by Level', `
## The same question, a different bar

Behavioral questions are often the same for mid-level and senior candidates. The **bar** is different. The interviewer asks "tell me about a time you dealt with ambiguity" and then judges whether the **scope** of the story, and what you did in it, fits the level you are interviewing for. Every company words this differently; the pattern below is common.

| Signal | Mid-level answer shows | Senior answer adds |
|---|---|---|
| **Scope** | Owns a feature or a project within one team | Work that spans teams or a whole system |
| **Ambiguity** | Turns an unclear ticket into a plan | Finds the problem worth solving before anyone has framed it |
| **Impact** | Delivers what was planned, measured | Changes an outcome for the business or for other teams |
| **Risk** | Handles problems as they come up | Anticipates them and designs them out |
| **Influence** | Persuades teammates | Changes what other teams do, without authority over them |
| **Growing others** | Helps peers when asked | Deliberately grows people; the team is better without them in the room |

A strong mid-level story is not a weak senior story. Interviewers for a mid role want to see **reliable ownership of well-defined work with good judgement**. Interviewers for a senior role want to see that plus **scope, anticipation and multiplying others**.

### Down-leveling

When a loop's evidence supports a lower level than the role, many companies offer the lower level. This is often called **down-leveling**. The usual causes in behavioral rounds:

- Every story is about a task you were handed, done well.
- "We" everywhere, so nothing shows the scope of *your* contribution.
- Stories with no trade-offs or risks: everything went to plan.
- No story where you changed what someone else did.

### Telling a story at the right level, honestly

The same events can show different signals depending on what you emphasise. You do not need bigger stories; you need to tell the parts that actually happened and that matter at the target level. **Never invent scope.** A senior interviewer will ask the follow-up that exposes it.

### Worked example: one story, two emphases

~~~text
Mid emphasis:
  I was asked to add CSV export. I streamed rows so large exports
  did not run out of memory, added tests, and shipped in a week.
  Export tickets dropped to zero.

Senior emphasis (same events, more of what happened):
  Three teams were each building their own export. I noticed while
  reviewing a PR, proposed one shared streaming export in a short
  doc, and got the other two leads to agree by showing their
  versions would time out on our largest tenants. I built the core
  and paired with each team for their first integration. All three
  products now use it; it handles exports of 2 million rows.
~~~

The senior version is not exaggerated: it tells the parts that show scope (three teams), finding the problem (noticed in a review), influence (the doc and the timeout evidence) and growing others (pairing). If those things did not happen, the mid version is the honest one, and it is a good mid-level answer.

### Common mistakes

- Senior candidates telling only task-level stories, because those are the ones that went smoothly.
- Mid candidates stretching claims to sound senior, then failing the follow-ups.
- Assuming impressive technology equals scope. Scope is about who and what your work affected.
- Leaving out the risk you anticipated, because "nothing went wrong". Nothing going wrong may be the senior signal.
`, [
  quiz({
    slug: 'quiz-senior-signal',
    prompt: 'Which detail in a story is the clearest **senior** signal?',
    options: [
      'I finished the feature two days ahead of the sprint deadline.',
      'I saw three teams building the same export and proposed one.',
      'I used a newer framework than the rest of the team was using.',
      'I wrote very thorough unit tests for every function I added.',
    ],
    answer: 1,
    hints: ['Senior signals are about scope, finding the problem and influence.'],
    explanation: 'Noticing duplicated work across teams and proposing a shared solution shows scope beyond your team and finding a problem nobody had framed. Finishing early and thorough tests are good mid-level execution; a newer framework says nothing about level.',
    skills: ['senior-signals'],
  }),
  quiz({
    slug: 'quiz-honest-level',
    prompt: 'You are interviewing for a **mid-level** role. Your best stories are about features you owned inside your team. What should you do?',
    options: [
      'Reframe them as cross-team initiatives so they sound senior',
      'Tell them well: clear ownership, decisions and measured results',
      'Avoid behavioral detail and talk mostly about the technology',
      'Borrow a bigger story from your lead and tell it as your own',
    ],
    answer: 1,
    hints: ['What does a mid-level bar actually ask for?'],
    explanation: 'For a mid-level role, owned features told with clear decisions and measured results are exactly the evidence the bar asks for. Inflating them invites follow-ups they will not survive, and borrowing a story is dishonest.',
    skills: ['senior-signals'],
  }),
  matchEx({
    slug: 'match-level-signals',
    prompt: 'Match each story detail to the signal it mainly shows.',
    pairs: [
      ['Noticed retries could double-charge before launch, and added idempotency keys', 'Anticipating risk'],
      ['Got two other teams to adopt a shared export by showing their timeouts', 'Influence without authority'],
      ['Paired with a new hire until she owned the billing module alone', 'Growing others'],
      ['Turned "make reports faster" into three specific slow reports to fix', 'Handling ambiguity'],
      ['Moved four products onto one export service used by 2,000 tenants', 'Scope across teams'],
    ],
    hints: ['Each detail answers a different row of the leveling table.'],
    explanation: 'Being able to name the signal behind each detail lets you choose which details to keep when you trim a story for a given level.',
  }),
  calibrateEx({
    slug: 'cal-level-scope',
    title: 'Score three answers for a senior role',
    prompt: 'The role is **senior engineer**. The question was **"Tell me about the most impactful thing you did last year."** Score each answer on scope and impact.',
    reviewOf: ref(M, 'scope-and-impact', 'write-level-retell'),
    dimensions: dims('scope', 'impact'),
    samples: [
      {
        title: 'Answer A',
        text: 'I picked up the ticket to add two-factor login and finished it in two sprints. I added TOTP, recovery codes and tests. It shipped on time and about 20% of users turned it on in the first month.',
        scores: [1, 2],
        rationale: 'A well-executed, measured feature that was handed to the candidate: strong at mid level, low scope for senior.',
      },
      {
        title: 'Answer B',
        text: 'Our incident reviews kept finding that nobody knew which team owned an alert. I proposed an ownership field on every alert, wrote the migration for 600 existing alerts with each team\'s lead, and added a check that blocks new alerts without an owner. Mean time to engage the right team fell from about 40 minutes to 10, across all eight teams.',
        scores: [3, 3],
        rationale: 'Found a cross-team problem, drove the change with other leads, designed out the risk, and measured the result across teams.',
      },
      {
        title: 'Answer C',
        text: 'I led the rewrite of our frontend from an old framework to React. It was a huge project that took most of the year, and the codebase is much more modern now.',
        scores: [2, 1],
        rationale: 'Possibly large scope, but "led" is never unpacked and "more modern" is not an impact anyone outside engineering would recognise.',
      },
    ],
    hints: ['Scope asks who and what the work affected, and who set its direction.'],
    explanation: 'Answer A is a good story at the wrong level for this role. Answer C claims scope without evidence. Answer B shows the senior pattern: a problem found across teams, agreement built with other leads, and a measured outcome for everyone.',
    skills: ['senior-signals'],
  }),
  stepsEx({
    slug: 'worked-uplevel-story',
    title: 'Worked example: telling a real story at the senior bar',
    prompt: 'A candidate preparing for a senior loop revisits a story they usually tell at mid level. Find the senior signals that actually happened.',
    steps: [
      {
        text: 'The usual telling: *"I added rate limiting to our public API. I used a token bucket per API key in Redis, and errors from abusive clients dropped by 90%."* The candidate asks what else happened that they normally leave out.',
        question: 'Which forgotten detail would most raise the scope of this story, if it is true?',
        options: [
          'They also tuned the Redis memory settings',
          'They wrote the limits policy with support and sales',
          'They used a sliding window in a first draft',
          'They finished the feature a week early',
        ],
        answer: 1,
      },
      {
        text: 'It is true: the candidate wrote the limits policy with support and sales, because limits affect paying customers. That is cross-functional scope. They also remember warning the team that the biggest customer would hit the limit on its nightly sync.',
        question: 'Which signal does that warning show?',
        options: ['Growing others', 'Anticipating risk', 'Handling conflict', 'Technical depth'],
        answer: 1,
      },
      {
        text: 'Spotting the nightly sync before launch is anticipating risk. They gave that customer a higher limit in advance. The senior telling: *"I proposed per-key limits after two abusive clients slowed the API for everyone. Because limits affect paying customers, I wrote the policy with support and sales, and I flagged before launch that our largest customer\'s nightly sync would hit the limit, so we gave them a higher tier. Errors from abusive clients fell 90% and no paying customer was throttled."* Every added clause happened; nothing was inflated.',
      },
    ],
    hints: ['Look for who else the work touched and what risk was avoided.'],
    explanation: 'Up-leveling a story means telling the parts that show scope and anticipation, which candidates often drop because they were not "the engineering part". If those parts did not happen, the honest mid-level telling stands.',
    skills: ['senior-signals'],
  }),
  spotEx({
    slug: 'spot-downlevel-line',
    format: 'pr-review',
    title: 'The line that reads as task-level',
    prompt: 'A senior candidate\'s answer to "Tell me about a time you set technical direction" got the note *"described executing someone else\'s plan; no evidence of setting direction."* Click the line that caused that note.',
    code: text(
      'Our three product teams each had their own way of running database migrations.',
      'Two outages in a quarter came from migrations that locked large tables.',
      'My manager gave me a ticket to write the migration runner the architect had designed.',
      'I built it to time-box locks and to require concurrent index builds on big tables.',
      'All three teams now use it, and we have had no migration outages in two quarters.',
    ),
    bugLines: [3],
    hints: ['Which line says who decided the direction?'],
    explanation: 'Line 3 says the architect designed it and the candidate was given a ticket to build it, which is the opposite of setting direction. If that is what happened, the story fits "delivering a cross-team tool", not "setting direction". If the candidate did shape the design, line 3 should say so with specifics.',
    skills: ['senior-signals'],
  }),
  typedFlashcard({
    slug: 'card-down-level',
    front: 'A candidate applies for a senior role, but the loop\'s evidence supports mid-level, so the offer is made at mid-level. What is this commonly called?',
    back: '**Down-leveling**: an offer at a lower level than the role applied for, based on the evidence from the loop.',
    accept: ['down-leveling', 'downleveling', 'down-levelling', 'down leveling', 'down-level', 'downlevel', 'down-leveled', 'downleveled'],
    explanation: 'In behavioral rounds, down-leveling usually comes from task-level stories, "we" everywhere, and no evidence of scope, risk or influence.',
  }),
  fillEx({
    slug: 'fill-level-table',
    mode: 'text',
    prompt: 'Complete the summary of how the bar changes from mid to senior.',
    template: 'A mid-level answer shows reliable ownership of well-defined work. A senior answer adds ___ beyond one team, anticipating ___ before it happens, and ___ without authority over the people involved.',
    blanks: [['scope'], ['risk', 'risks', 'problems', 'failure'], ['influence', 'influencing']],
    hints: ['Three rows of the leveling table.'],
    explanation: 'Scope, anticipation and influence are the most common gaps between a strong mid answer and a senior one.',
  }),
  writtenEx({
    slug: 'write-level-retell',
    title: 'Retell one story for the level you are targeting',
    difficulty: 3,
    prompt: 'Pick one story from your bank. Write it twice in at most 150 words each: once at a **mid-level** emphasis, and once at a **senior** emphasis using only things that actually happened. Then list which leveling signals the senior version shows, and say honestly whether the story is strong enough for a senior loop.\n\nSelf-assessed. "This story is a mid-level story" is a valid conclusion.',
    starter: 'Mid emphasis:\n\nSenior emphasis:\n\nSignals shown:\n\nHonest verdict:\n',
    solution: 'Mid emphasis: I was asked to fix our slow tenant report. I found it aggregated two million rows on every load, added an hourly summary table, and got load time from 8 seconds to under 1. Finance confirmed an hour of staleness was fine.\n\nSenior emphasis: While fixing our slow tenant report, I noticed two other teams had the same pattern in their dashboards and were planning their own caches. I wrote a one-page proposal for a shared summary-table pattern with a staleness label in the UI, reviewed it with both leads, and built the first version. Both teams adopted it in the next quarter; all three dashboards now load in under a second, and finance signed off on hourly staleness once, for all of them.\n\nSignals shown: scope across three teams; finding a problem nobody had framed; influence without authority (two other leads adopted it); a risk designed out (the staleness label avoids confused users).\n\nHonest verdict: The senior version is true and shows scope and influence, so I will use it for senior loops. It is thin on growing others, so I will pair it with my mentoring story.',
    rubric: [
      { id: 'mid-two-versions', label: 'Mid bar: both versions are at most 150 words and describe the same events.' },
      { id: 'mid-no-invention', label: 'Mid bar: the senior version adds only things that happened, with no inflated role or numbers.' },
      { id: 'mid-signals-named', label: 'Mid bar: the signals listed actually appear in the senior text.' },
      { id: 'mid-verdict', label: 'Mid bar: the verdict is honest, including "this is a mid-level story" if that is the truth.' },
      { id: 'senior-cross-team', label: 'Senior bar: the senior version shows scope beyond your team and a risk anticipated or designed out.' },
      { id: 'senior-gap-plan', label: 'Senior bar: the verdict names which signal the story still lacks and which other story covers it.' },
    ],
    hints: ['Write the mid version first; then ask who else the work touched.', 'If the senior version needs anything that did not happen, stop and pick another story.'],
    explanation: 'Retelling for level is where honesty matters most. The exercise trains you to look for the scope, risk and influence that really were there, and to accept when a story belongs at mid level.',
    skills: ['senior-signals'],
  }),
]);

// ---------- Lesson 2: influence and growing others ----------

const influenceMentoring = lesson('influence-and-mentoring', 'Influence Without Authority and Growing Others', `
## Changing what people do when you cannot tell them to

Influence questions ("Tell me about a time you convinced another team to change direction") test whether you can get things done through people who do not report to you. At senior level this is often the main signal.

### Moves that work, roughly in order

1. **Understand their goals and constraints.** Another team's "no" usually has a reason: a deadline, an on-call burden, a past incident.
2. **Bring evidence that matters to them**, not just to you: their error rate, their pages, their customers.
3. **Write it down.** A short proposal or design doc, often called an **RFC** (request for comments), lets people respond on their own time and makes the decision visible.
4. **Lower the cost of saying yes.** Do the first part of the work, build a prototype, offer to pair on their integration.
5. **Find allies** who share the problem.
6. **Escalate as a last resort**, and do it cleanly: both options written down fairly, with a recommendation.

The outcome to report is **adoption**: did they actually change what they do?

### Growing others

Mentoring questions ("Tell me about a time you helped someone grow") need a **specific person**, their goal, what you did, and **evidence they grew**. "I helped juniors a lot" is not a story. Good actions include pairing with gradually less help, delegating a real task with a safety net, reviews that teach the why, and creating chances for them to be visible. Good evidence: they later did it alone, took over an area, got promoted, taught someone else.

### Worked example: an influence story

~~~text
Situation  The payments team's client retried every failure
           immediately, three times. During provider outages it
           tripled our load and paged my team.
Their view They had a launch in three weeks and no time for
           changes that were not on their roadmap.
Evidence   I pulled two months of pages: 60% of my team's night
           pages traced back to those retries.
Proposal   A one-page RFC: exponential backoff with jitter,
           honouring Retry-After, behind a flag.
Lower cost I wrote the change against their client and offered to
           pair on the review; it took them one hour.
Outcome    They merged it before their launch. Night pages for my
           team fell by half the next month, and two other teams
           copied the client.
~~~

Each move is visible: their constraint is stated fairly, the evidence is about shared pain, the proposal is written, the cost of yes is near zero, and the outcome is adoption plus a number.

### Common mistakes

- Influence by escalation alone ("I went to their director").
- Evidence that only matters to you ("it would make my code cleaner").
- Mentoring stories with no named person and no evidence of growth.
- Claiming you mentored someone who simply sat near you.
- Leaving out what the other team got from the change.
`, [
  quiz({
    slug: 'quiz-influence-first-move',
    prompt: 'Another team refuses to change an API your team depends on. What is usually the **best first move**?',
    options: [
      'Escalate to their manager and ask for a decision this week',
      'Find out what constraint is behind their "no" before arguing',
      'Build a workaround on your side and stop depending on them',
      'Repeat your request in their channel until they reconsider',
    ],
    answer: 1,
    hints: ['A "no" usually has a reason you have not heard yet.'],
    explanation: 'Understanding the constraint (a deadline, an on-call burden, an old incident) tells you what evidence and what offer might change their mind. Escalating first damages the relationship, a workaround may be right later but skips the conversation, and repeating yourself is not influence.',
    skills: ['senior-signals'],
  }),
  quiz({
    slug: 'quiz-mentoring-evidence',
    prompt: 'Which sentence is the strongest **evidence** in a mentoring story?',
    options: [
      'I spent a lot of time helping the junior engineers on my team.',
      'Six months later she ran the billing on-call rotation herself.',
      'I always make myself available for questions from new people.',
      'People often tell me that I am a really good mentor to have.',
    ],
    answer: 1,
    hints: ['Evidence of growth is about what the other person can now do.'],
    explanation: 'Her running the rotation herself is evidence that she grew. The other three describe the candidate\'s effort or reputation, which says little about whether anyone actually got better.',
    skills: ['senior-signals'],
  }),
  calibrateEx({
    slug: 'cal-influence',
    title: 'Score three influence answers',
    prompt: 'The question was **"Tell me about a time you got another team to change something."** Score each answer on influence and impact.',
    reviewOf: ref(M, 'influence-and-mentoring', 'int-influence-followups'),
    dimensions: dims('influence', 'impact'),
    samples: [
      {
        title: 'Answer A',
        text: 'The platform team would not upgrade our logging library. I raised it in several meetings, and when that did not work I asked my director to talk to their director. They upgraded it the next sprint.',
        scores: [1, 1],
        rationale: 'Repetition and then escalation; it worked, but no influence skill is visible and the impact is not stated.',
      },
      {
        title: 'Answer B',
        text: 'The data team\'s nightly export locked our orders table for 20 minutes. They said they had no time. I measured the lock, showed it caused 40 failed checkouts a night, wrote a short proposal to read from the replica instead, and opened the pull request against their job myself. They merged it the same week, and the failed checkouts went to zero.',
        scores: [3, 3],
        rationale: 'Understood their constraint, brought evidence that mattered, lowered the cost to near zero, and measured adoption.',
      },
      {
        title: 'Answer C',
        text: 'The mobile team kept using an old endpoint we wanted to remove. I wrote up why the new one was better and sent it to them. They agreed and switched over a couple of months later.',
        scores: [2, 1],
        rationale: 'A written case and an outcome, but no sign of understanding their side or lowering the cost, and no measured result.',
      }
    ],
    hints: ['Influence scores the method; impact scores what changed.'],
    explanation: 'Escalation (Answer A) can be right, but as the only move it shows little influence. Answer C makes a written case but never engages with the other team\'s cost. Answer B shows the full sequence: their constraint, shared evidence, a written proposal and a near-zero cost of yes.',
    skills: ['senior-signals'],
  }),
  interviewEx({
    slug: 'int-influence-followups',
    title: 'Mock round: influence follow-ups',
    prompt: 'You told the story of getting the payments team to add backoff to their retrying client. The interviewer digs in. Facts: their launch was three weeks away; 60% of your team\'s night pages traced to their retries; you wrote the change and offered to pair.',
    dimensions: [['influence', 'Influence', 2], ['candor', 'Candor', 1]],
    threshold: 5,
    clarify: {
      maxQuestions: 1,
      questions: [
        { id: 'level', text: 'Before I answer: is this role expected to lead work across teams?', answer: 'Yes, it is a senior role; cross-team work is a big part of it.', tag: 'useful' },
        { id: 'stack', text: 'Do you want to know which language their client was written in?', answer: 'Not really. Go on.', tag: 'costly' },
      ],
    },
    nodes: {
      opening: { text: 'Why did they say no at first?', responses: [
        { text: 'They had a launch in three weeks and no room for unplanned changes.', next: 'evidence', scores: { influence: 1, candor: 1 } },
        { text: 'They were being territorial about their code, which happens a lot.', next: 'fair', scores: { candor: -1 } },
        { text: 'I am not sure they did; I think they just had not prioritised it.', next: 'evidence', scores: { candor: 0 } },
      ] },
      fair: { text: 'Territorial? What do you think their reason actually was?', responses: [
        { text: 'Honestly, a launch three weeks out. That was a fair reason to say no.', next: 'evidence', scores: { candor: 2 } },
        { text: 'I think they just did not like other teams touching their client.', next: 'end', scores: { candor: -1 } },
        { text: 'I did not ask them; it seemed obvious enough at the time to me.', next: 'end', scores: { influence: -1 } },
      ] },
      evidence: { text: 'So what changed their mind?', responses: [
        { text: 'Pages data: 60% of our night pages came from their retries.', next: 'cost', scores: { influence: 2 } },
        { text: 'I explained that backoff is the standard best practice now.', next: 'cost', scores: { influence: 0 } },
        { text: 'My manager raised it with their manager after I asked him.', next: 'cost', scores: { influence: -1 } },
      ] },
      cost: { text: 'They still had a launch. How did they find the time?', responses: [
        { text: 'I wrote the change against their client and paired on review.', next: 'outcome', scores: { influence: 2 } },
        { text: 'They worked a bit later that week; it was not a huge change.', next: 'outcome', scores: { influence: 0 } },
        { text: 'They pushed their launch back a week to make room for it all.', next: 'outcome', scores: { candor: 0 } },
      ] },
      outcome: { text: 'How do you know it actually helped?', responses: [
        { text: 'Night pages halved the next month, and two teams copied it.', scores: { influence: 1, candor: 1 } },
        { text: 'Everyone agreed it was a good change, so I assume it helped.', scores: { candor: -1 } },
        { text: 'It was the right thing to do, so I did not need to measure it.', scores: { candor: -1 } },
      ] },
      end: { text: 'Okay. Let us move on.' },
    },
    hints: ['State their reason fairly before your own.', 'The best influence lowers the other team\'s cost of saying yes.'],
    explanation: 'A passing walk states the other team\'s constraint fairly, shows evidence that mattered to both teams, lowers their cost to an hour, and measures adoption. Calling them territorial can be recovered by naming the real reason; escalation and "best practice" score low on influence because they do not engage with the other team\'s position.',
    skills: ['senior-signals'],
  }),
  parsonsEx({
    slug: 'parsons-influence-story',
    title: 'An influence story in order',
    prompt: 'Arrange the sentences into an influence story: the problem, their constraint, your evidence, your proposal, how you lowered the cost, the outcome. Leave out the sentence that does not belong.',
    lines: [
      'The search team\'s nightly reindex slowed our API to 3 seconds every night at 1 a.m.',
      'They could not move it, because their European customers needed fresh results by morning.',
      'I graphed our latency next to their reindex and showed that 1 a.m. was also our APAC peak.',
      'Given that overlap, I proposed throttling the reindex to half speed during the APAC peak hour.',
      'I wrote the throttle as a config option in their job, so the change was one line for them.',
      'They turned it on that week; our nightly p95 went back to 400 ms and their results were still fresh.',
    ],
    distractors: ['In the end I asked my director to tell them to move it to the weekend.'],
    hints: ['"Given that overlap" depends on the graph; "the throttle" depends on the proposal.'],
    explanation: 'The constraint comes before the evidence because the evidence answers it: the reindex could not move, so the candidate found the overlap and proposed a change that kept the other team\'s goal intact. The distractor is escalation used instead of influence.',
  }),
  stepsEx({
    slug: 'worked-mentoring-story',
    title: 'Worked example: a mentoring story with evidence',
    prompt: 'Build a mentoring answer step by step.',
    steps: [
      {
        text: 'The question: *"Tell me about a time you helped someone grow."* The candidate\'s first draft: *"I mentor all the juniors on my team and I am always happy to help."*',
        question: 'What does the story need first?',
        options: [
          'A specific person and the goal they had',
          'A list of all the juniors on the team',
          'A statement of their mentoring philosophy',
          'How many hours a week they spend on it',
        ],
        answer: 0,
      },
      {
        text: 'Specific person: *"Ravi joined from a frontend role and wanted to own backend work, but he had never designed a database schema."* Now the actions.',
        question: 'Which approach shows the most deliberate mentoring?',
        options: [
          'Designing the schemas for Ravi and explaining them afterwards',
          'Pairing on the first schema, then reviewing his second alone',
          'Sending Ravi a list of good books on database design to read',
          'Telling Ravi to ask whenever he had any questions about it',
        ],
        answer: 1,
      },
      {
        text: '*"I paired with him on the first schema, talking through each choice. For the second, he designed it alone and I reviewed it with questions instead of fixes."* Gradually less help is the deliberate part. Now the evidence.',
        question: 'Which is the best evidence that Ravi grew?',
        options: [
          'He said he enjoyed working together with the candidate',
          'He later designed the invoices schema and reviewed others\'',
          'He attended every pairing session that the candidate set up',
          'He read all the database books that the candidate had sent',
        ],
        answer: 1,
      },
      {
        text: '*"Three months later he designed the invoices schema on his own, and he now reviews schema changes for the team."* Specific person, a goal, actions with less help over time, and evidence of what he can do now. One line of reflection can follow: *"I learned to ask questions in reviews instead of writing the fix, which I now do with everyone."*',
      },
    ],
    hints: ['Evidence of growth is about what the other person can do now.'],
    explanation: 'Mentoring stories need a specific person, deliberate actions that reduce help over time, and evidence the person grew. Effort and enjoyment are not evidence.',
    skills: ['senior-signals'],
  }),
  reviewEx({
    slug: 'review-mentoring-answer',
    title: 'Review a mentoring answer',
    prompt: 'The question was **"Tell me about a time you grew someone on your team."** Flag each line that needs a comment, with its category. Lines that are fine need no flag.',
    diff: transcript(
      'Ana joined us as a graduate and wanted to be on the on-call rotation within six months.',
      'For her first month I would normally have her shadow me on every page.',
      'Instead she shadowed me for two weeks, then took pages herself with me as backup.',
      'I wrote a short runbook for each alert she found confusing, and she added her own notes to them.',
      'She is definitely one of the best engineers on the team now.',
      'In month five she took the rotation alone, and she now trains new joiners on it.',
    ),
    categories: ANSWER_CATEGORIES,
    issues: [
      { find: 'I would normally have her shadow', category: 'hypothetical', note: 'Describes a usual practice; the next line says what actually happened, so this line can go.' },
      { find: 'definitely one of the best engineers', category: 'no-evidence', note: 'A judgement with no evidence; line 6 is the evidence, so lead with that instead.' },
    ],
    hints: ['One line is about what usually happens; one is an opinion where evidence should be.'],
    explanation: 'The story has a specific person, a goal, actions that hand over responsibility gradually, and real evidence (she took the rotation alone and trains others). The hypothetical and the unsupported praise are the only weak lines.',
    skills: ['senior-signals'],
  }),
  typedFlashcard({
    slug: 'card-rfc',
    front: 'A short written proposal shared with other teams for comment before a cross-team change is often called an ___. (three letters)',
    back: 'An **RFC**, a request for comments. Some teams call it a design doc or a proposal.',
    accept: ['RFC', 'an RFC', 'request for comments'],
    explanation: 'Writing the proposal down lets people respond on their own time and makes the decision and its reasons visible later.',
  }),
  matchEx({
    slug: 'match-influence-tactics',
    prompt: 'Match each action in an influence story to the move it represents.',
    pairs: [
      ['Asked the other lead what made the change risky for them', 'Understand their constraint'],
      ['Showed that 60% of their errors came from the old client', 'Evidence that matters to them'],
      ['Shared a one-page proposal for comments before the meeting', 'Write it down'],
      ['Opened the pull request against their repo myself', 'Lower the cost of yes'],
      ['Sent both options with a recommendation to the two directors', 'Escalate cleanly'],
    ],
    hints: ['The moves come from the lesson\'s list, in roughly that order.'],
    explanation: 'Interviewers listen for these moves because each one shows a skill: empathy, evidence, clarity, generosity with effort, and fair escalation when nothing else works.',
  }),
  writtenEx({
    slug: 'write-influence-story',
    title: 'Write an influence or mentoring story',
    difficulty: 2,
    prompt: 'Write one story of either **influence without authority** or **growing someone**, 200-300 words.\n\n- Influence: their constraint, your evidence, your proposal, how you lowered their cost, and the adoption outcome.\n- Growing someone: a specific person and goal, what you did with gradually less help, and evidence of what they can do now.\n\nSelf-assessed.',
    starter: 'Which kind:\n\nStory:\n',
    solution: 'Which kind: Influence.\n\nStory: The billing team\'s invoice job ran at 9 a.m., our busiest hour, and its queries slowed the customer dashboard to about 4 seconds every morning. Their lead said they could not move it, because finance needed invoices before the day started in Europe. I graphed dashboard latency next to their job\'s run time for two weeks; the overlap was exact, and so was a second spike from their retry loop. I wrote a one-page proposal: keep the 9 a.m. start, but read from the replica, and add a small delay between retries. I made the replica change myself in a pull request against their job and asked their lead to review it with me; it took about 40 minutes. They merged it that week. Morning dashboard p95 went from about 4 seconds to 500 ms, invoices still arrived on time, and the billing team later used the same replica pattern for their monthly reports.',
    rubric: [
      { id: 'mid-specific', label: 'Mid bar: a specific situation and a specific team or person, not "people in general".' },
      { id: 'mid-their-side', label: 'Mid bar: states the other side\'s constraint or goal fairly (influence), or the person\'s own goal (mentoring).' },
      { id: 'mid-actions', label: 'Mid bar: your actions are first-person and visible (evidence, proposal, pairing, reduced help over time).' },
      { id: 'mid-outcome', label: 'Mid bar: the outcome is adoption or growth you can point to, ideally with a number.' },
      { id: 'senior-cost-of-yes', label: 'Senior bar: shows how you lowered the other side\'s cost (influence) or handed over ownership on purpose (mentoring).' },
      { id: 'senior-spread', label: 'Senior bar: the effect spread beyond the first change (another team copied it, the person now teaches others).' },
    ],
    hints: ['Write the other side\'s constraint before your own argument.', 'End with what changed in what they do, not with how you felt.'],
    explanation: 'Influence and mentoring are the competencies where senior candidates most often have the least prepared. A story with a fair view of the other side, visible moves and a real outcome covers both the mid and senior bar.',
    skills: ['senior-signals'],
  }),
]);

export default module_(M, 'Leveling: Mid vs Senior Signals', [scopeImpact, influenceMentoring]);
