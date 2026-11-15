import { lesson, module_, quiz, flashcard, fillEx, spotEx, matchEx, stepsEx, writtenEx } from '../_lib.mjs';
import { calibrateEx, interviewEx, reviewEx, typedFlashcard } from '../_formats.mjs';
import { ref, text, transcript, dims, ANSWER_CATEGORIES } from './_local.mjs';

const M = 'scoring';

// ---------- Lesson 1: what the interviewer writes down ----------

const theScorecard = lesson('the-scorecard', 'What the Interviewer Writes Down', `
## A behavioral round is an evidence-gathering exercise

Most companies that run behavioral rounds use some form of **structured interview**. Before you walk in, someone has decided which **competencies** this round covers (for example ownership, handling conflict, dealing with ambiguity) and which lead questions probe them. The interviewer's job is not to decide whether they like you. It is to collect **evidence** for each competency and write it down.

The shape below is common, though every company's details differ:

1. A lead question: *"Tell me about a time you had to fix something nobody had asked you to fix."*
2. Follow-up questions that drill into your answer (what you did, why, what happened, what you would change).
3. Notes taken during the answer, close to what you actually said.
4. After the interview, a score per competency, usually on a four-point scale with no middle (strong no, no, yes, strong yes), and a short written justification that cites the notes.
5. A debrief where other people read those notes. **They never heard you.** They only see what was written down.

That last point decides how you should answer. A vivid impression that leaves no concrete note behind is worth nothing in the debrief.

### What counts as evidence

The underlying idea is that **past behaviour predicts future behaviour**. So the evidence interviewers look for is about things that happened:

- a specific situation (when, where, how big),
- actions *you* took, in the first person,
- decisions you made and why, including what you chose not to do,
- the outcome, ideally measured,
- what you learned or changed afterwards.

"I would always talk to the stakeholders first" is a **hypothetical**. It describes what you believe, not what you did, and it usually scores low even if it is sensible.

### Worked example: from answer to notes to score

Lead question: *"Tell me about a time you took ownership of a problem outside your job."*

~~~text
Candidate: Our nightly invoice export kept failing and support was
re-running it by hand every morning. It wasn't my service, but I
was on the team that consumed it. I read the logs for a week and
found it timed out on customers with over 10,000 invoices. I wrote
up the cause, offered to pair with the owning team, and we moved the
export to a paged background job. Support stopped the manual reruns
and the failures went from about three a week to zero for the next
two months.
~~~

The interviewer's notes might read:

- *Not their service; noticed manual reruns by support.*
- *Read logs for a week; found timeout over 10k invoices.*
- *Wrote up cause; offered to pair with owning team (did not just file a ticket).*
- *Result: ~3 failures/week to 0 for 2 months; manual reruns stopped.*
- *Gap: "we moved it" — unclear who built the paged job. Ask next time.*

Score for ownership: **yes**, with the gap noted. Each bullet is something the debrief can check against the rubric. Notice the last bullet: the one sentence that slipped into "we" is exactly what the interviewer flagged.

### Common mistakes

- Answering with opinions and principles ("I believe in ownership") instead of an event.
- Telling a story that is entertaining but leaves nothing specific to write down.
- Switching to "we" at the moment you describe the actions, which is the part that is scored.
- Treating the round as a chat. It is friendly, but it is being recorded.
- Assuming the interviewer will remember the tone of your answer in a debrief three days later.
`, [
  quiz({
    slug: 'quiz-useful-note',
    prompt: 'Which interviewer note gives a debrief the **most** usable evidence about ownership?',
    options: [
      'Seemed very passionate about quality and customers.',
      'Found the timeout in logs; offered to pair with owners.',
      'Strong communicator; would be great on any team.',
      'Talked about ownership a lot and gave some good principles.',
    ],
    answer: 1,
    hints: ['Which note could someone who never met the candidate check against a rubric?'],
    explanation: 'Only the second note records actions the candidate took. "Passionate", "strong communicator" and "good principles" are impressions: a debrief cannot weigh them against a rubric, and a skeptical reader will discount them.',
    skills: ['behavioral-signals'],
  }),
  typedFlashcard({
    slug: 'card-hypothetical',
    front: 'An interviewer asks "Tell me about a time you..." and the candidate answers "I would usually...". What kind of answer is that? (one word)',
    back: 'A **hypothetical** answer: it describes what the candidate believes they would do, not something that happened, so it gives little evidence.',
    accept: ['hypothetical', 'a hypothetical', 'hypothetical answer'],
    explanation: 'Behavioral rounds rest on the idea that past behaviour predicts future behaviour. A hypothetical is not past behaviour, so many rubrics score it as weak or missing evidence.',
  }),
  quiz({
    slug: 'quiz-no-midpoint',
    prompt: 'Many behavioral scorecards use four levels (strong no, no, yes, strong yes) with **no middle score**. What does that design force the interviewer to do?',
    options: [
      'Rate every candidate as a strong yes or a strong no',
      'Lean one way on each competency and justify it',
      'Skip any competency the answer did not cover',
      'Agree with the other interviewers before scoring',
    ],
    answer: 1,
    hints: ['What happens to "not sure" when there is no middle option?'],
    explanation: 'Without a midpoint, an interviewer cannot park a candidate on "average". They must lean yes or no and point at the notes that justify the lean. That is why thin evidence often turns into a "no": an interviewer who cannot cite anything has trouble justifying a yes.',
    skills: ['behavioral-signals'],
  }),
  stepsEx({
    slug: 'worked-notes-to-score',
    title: 'Worked example: an answer becomes notes, then a score',
    prompt: 'Follow an interviewer turning one answer about ambiguity into notes and a score.',
    steps: [
      {
        text: 'Lead question: *"Tell me about a time the requirements were unclear."* The candidate: "We got a ticket to add bulk import. Nobody knew the file format. I asked for three real files from customers, found they used two different column orders, and proposed supporting both with a header check. Product agreed. We shipped in two weeks." The interviewer writes notes as they go.',
        question: 'Which detail is the interviewer most likely to write down as evidence for ambiguity?',
        options: [
          'The feature was a bulk import',
          'They asked for three real customer files',
          'The candidate stayed calm about the unclear spec',
          'Shipping took two weeks',
        ],
        answer: 1,
      },
      {
        text: 'Asking for real files is a concrete action that **reduced** the ambiguity, so it goes in the notes: *"Asked for 3 real files; found 2 column orders; proposed header check; product agreed."* The feature name and the timeline are context. "Seemed calm" is an impression and stays out.',
        question: 'The interviewer notices one gap in this answer. Which is it?',
        options: [
          'It never says what the result was for customers',
          'It names too many specific numbers',
          'It does not say which programming language was used',
          'It is too short to be scored',
        ],
        answer: 0,
      },
      {
        text: '"We shipped in two weeks" is delivery, not an outcome. Did imports succeed? Did support tickets drop? The interviewer notes *"Result: shipped; no outcome given"* and plans a follow-up: *"How did you know it worked?"*',
        question: 'Before the follow-up, how will this answer most likely be scored for ambiguity?',
        options: [
          'Strong no: the result is missing',
          'Strong yes: the answer was short',
          'Yes: good actions, result still to probe',
          'No score is possible until the debrief meets',
        ],
        answer: 2,
      },
      {
        text: 'The actions are exactly what the competency asks for, so it leans **yes**. The missing result keeps it from strong yes. If the follow-up produces "failed imports went from 30% to under 2%", the score can move up. The notes, not the impression, carry the decision.',
      },
    ],
    hints: ['Interviewers write down actions and outcomes, not feelings.'],
    explanation: 'Notes keep the actions that address the competency, mark the gaps, and set up a follow-up. A score is a lean backed by those notes. Knowing this tells you what to say: concrete actions and a real outcome.',
    skills: ['behavioral-signals'],
  }),
  matchEx({
    slug: 'match-note-competency',
    prompt: 'Match each interviewer note to the competency it is evidence for.',
    pairs: [
      ['Not their service; read logs for a week; offered to pair with owners', 'Ownership'],
      ['Disagreed with lead on caching; built a benchmark; lead changed plan', 'Handling conflict'],
      ['No spec for import format; asked for 3 real files; proposed header check', 'Dealing with ambiguity'],
      ['Migration locked the table for 4 min; added a lock-timeout check to CI', 'Learning from failure'],
      ['Paired weekly with a new hire; she shipped her first feature alone in week 6', 'Growing others'],
    ],
    hints: ['Look for the verb in each note: what did the candidate do?'],
    explanation: 'Each note records an action that matches one competency. Keeping this mapping in your head is the first step to choosing stories: you want each story to leave notes like these, for the competency the question is about.',
  }),
  calibrateEx({
    slug: 'cal-ownership-answers',
    title: 'Score three ownership answers',
    prompt: 'The question was: **"Tell me about a time you fixed something nobody asked you to fix."** Score each answer from 0 to 3 on each dimension, using the scoring guide.',
    dimensions: dims('ownership', 'impact'),
    samples: [
      {
        title: 'Answer A',
        text: 'Our team always fixes things when we see them, that is really the culture there. For example, last year we had a lot of flaky tests, which was frustrating for everyone because the build kept failing for no reason and people were re-running pipelines all day. So we decided as a group to clean them up over a few sprints. Everyone pitched in, the QA folks too, and the build got much better. I think that kind of shared ownership is what I like most about a team.',
        scores: [0, 1],
        rationale: 'The longest answer and the emptiest: only "we", "everyone" and "as a group", so nothing tells you what this person did. "The build got much better" is a vague result.',
      },
      {
        title: 'Answer B',
        text: 'The admin search page took about 9 seconds on large accounts. It wasn\'t on any roadmap. I profiled it on a Friday, found a missing index on the tenant and created-at columns, wrote the migration and asked our DBA to review the lock risk. Search dropped to under 400 ms and the related support tickets stopped. I chose not to rewrite the query builder, which was tempting, because the index fixed 95% of it.',
        scores: [3, 3],
        rationale: 'Personal actions, a decision with a reason (not rewriting the query builder), and a measured result tied to support load.',
      },
      {
        title: 'Answer C',
        text: 'I noticed our error logs were full of the same warning from the payments client. I raised it in standup and ended up fixing the configuration so the warning went away. It made the logs easier to read.',
        scores: [2, 1],
        rationale: 'The candidate clearly did the fix, but no decision or reasoning is visible and the result is soft ("easier to read").',
      },
    ],
    hints: ['Score ownership on how clearly you can tell what the candidate did, not on how impressive the problem was.'],
    explanation: 'Calibration means scoring what is on the page. Answer A sounds pleasant and gives nothing. Answer C is honest but thin on result. Answer B is what a "strong yes" note comes from: first-person actions, a reasoned decision, and a number.',
    skills: ['behavioral-signals'],
  }),
  spotEx({
    slug: 'spot-hypothetical-line',
    format: 'pr-review',
    title: 'The line that scored as missing evidence',
    prompt: 'The question was "Tell me about a time you disagreed with a technical decision." In the debrief, the interviewer\'s note reads: *"Switched to hypotheticals partway; no evidence of how the disagreement was actually resolved."* Click the line that caused that note.',
    code: text(
      'My lead wanted to cache the whole product catalogue in memory on each server.',
      'I thought it would go stale when merchants edited prices.',
      'I wrote a short doc showing that 4% of products change price every hour.',
      'In a case like that I would normally suggest a shorter TTL and let the team decide.',
      'We kept the cache, but it is still sometimes out of date.',
    ),
    bugLines: [4],
    hints: ['Find the line that stops describing events.'],
    explanation: 'Line 4 switches from what happened to what the candidate "would normally" do, right where the interviewer needed to hear how the disagreement was resolved. The other lines are events. A fix is to say what actually happened next: "I proposed a 5-minute TTL in the doc; my lead agreed for price fields only."',
    skills: ['behavioral-signals'],
  }),
  fillEx({
    slug: 'fill-evidence-rule',
    mode: 'text',
    prompt: 'Complete the rule that behavioral scoring is built on.',
    template: 'Interviewers score each ___ separately, using notes of what the candidate actually did. The idea is that past ___ predicts future behaviour, so a "what I would do" answer is a ___ and earns little credit.',
    blanks: [['competency', 'signal', 'dimension'], ['behaviour', 'behavior'], ['hypothetical']],
    hints: ['The three words are: the unit that gets a score, what the past consists of, and the name for a "would" answer.'],
    explanation: 'Competencies are scored one at a time from notes. Past behaviour is the evidence, and a hypothetical answer is a belief about yourself rather than evidence.',
  }),
  writtenEx({
    slug: 'write-interviewer-notes',
    title: 'Be the interviewer: notes and a score',
    difficulty: 2,
    prompt: 'You are the interviewer for the competency **dealing with ambiguity**. Read the answer, then write (1) the notes you would keep, as short bullets, (2) a score on the four-point scale (strong no, no, yes, strong yes), and (3) one follow-up question you would ask.\n\n> "Product asked for \'better notifications\'. There was no spec. I pulled the last three months of support tickets that mentioned notifications and found two complaints dominated: duplicate emails, and no way to mute a project. I wrote a one-page proposal covering only those two, with mute as the first slice. My PM agreed. We shipped mute in a sprint. I never got to the duplicates because the team was moved to billing work."',
    starter: 'Notes:\n- \n\nScore:\n\nFollow-up question:\n',
    solution: 'Notes:\n- No spec; ask was "better notifications".\n- Pulled 3 months of support tickets; found 2 dominant complaints (duplicates, no mute).\n- Wrote 1-page proposal scoped to those 2; mute as first slice.\n- PM agreed; mute shipped in a sprint ("we" here: unclear who built it).\n- Duplicates never done; team moved to billing.\n- No outcome measured for mute.\n\nScore: yes. The actions are exactly what the competency asks for: turning a vague request into evidence (support tickets) and a scoped proposal. It is not a strong yes because there is no measured outcome and the duplicates thread is left hanging without reflection.\n\nFollow-up question: "After mute shipped, how did you know it helped? And what happened to the duplicate-email problem?"',
    rubric: [
      { id: 'mid-notes-actions', label: 'Mid bar: the notes record the candidate\'s actions (tickets, two complaints, scoped proposal) rather than impressions.' },
      { id: 'mid-gap-noted', label: 'Mid bar: the notes flag at least one gap, such as the missing outcome or the "we shipped".' },
      { id: 'mid-score-justified', label: 'Mid bar: the score is a clear lean (yes or no) justified by pointing at specific notes.' },
      { id: 'mid-followup', label: 'Mid bar: the follow-up targets the biggest gap instead of asking for a new story.' },
      { id: 'senior-unfinished', label: 'Senior bar: notes the unfinished duplicate-email work and whether the candidate showed any reflection about leaving it.' },
    ],
    hints: ['Write the notes before deciding the score.', 'Which part of the story could a skeptical debrief member question?'],
    explanation: 'Writing an interviewer\'s notes for someone else\'s answer shows you what yours must contain. The actions here are strong; the outcome is missing. That is the most common gap in real answers, and the follow-up that exposes it is the one you should be ready for.',
    skills: ['behavioral-signals'],
  }),
]);

// ---------- Lesson 2: strong evidence, weak evidence, red flags ----------

const redFlags = lesson('evidence-and-red-flags', 'Strong Evidence, Weak Evidence and Red Flags', `
## Two kinds of bad answer

A weak answer leaves too little evidence. A **red-flag** answer leaves evidence of the wrong thing. Interviewers write red flags down word for word, because they are the notes most likely to decide a debrief.

### Weak evidence (scores low, rarely fatal)

- **Team-only language:** "we decided", "the team built". The scorer cannot credit you.
- **No outcome:** the story stops at "we shipped it".
- **Vague claims:** "it improved performance a lot", with no number or observation.
- **Thin stakes:** a story so small that it cannot show the competency (a "conflict" about tabs versus spaces).

### Red flags (written down verbatim)

- **Blame:** the failure was the PM's, QA's, or "the offshore team's". Even when it is partly true, an answer built on blame says you will blame your next team.
- **Disparaging a former employer or colleague**, especially by name or with contempt.
- **A failure that is not a failure:** "I care too much", "I worked too hard".
- **Claims that collapse under follow-up:** "I designed the whole system", then you cannot explain one part of it.
- **Avoiding the question:** asked about a conflict, you describe a time everyone agreed.

### Strong evidence

The opposite of each: first-person actions, stakes that fit the competency, a measured result, other people described fairly (including their reasons), and a lesson you can show you applied.

### Worked example: one answer, two red flags

Question: *"Tell me about a project that went wrong."*

~~~text
1  The release slipped by three weeks.
2  Honestly the PM kept changing the requirements, so it wasn't on us.
3  QA also missed the bug that caused the rollback.
4  I rewrote the date parsing and added tests for the time zones.
5  After that we never had that kind of bug again.
~~~

Lines 2 and 3 are red flags: the candidate assigns the failure to two other roles and owns none of it. Line 4 is good evidence. Line 5 is a weak claim (how do they know?). A stronger version keeps line 4, replaces 2 and 3 with the candidate's own part ("I estimated without checking how often requirements had changed on the last two projects"), and gives evidence for line 5 ("we had zero time-zone incidents in the next six releases").

### Common mistakes

- Thinking honesty about other people's mistakes is the same as blame. You can state facts about others; the answer should still centre on your part.
- Picking a failure so safe that it reads as a humble-brag.
- Rescuing a red flag with more justification. Acknowledge it and move to your part.
- Assuming the interviewer will "get" sarcasm or a joke about a former employer. In notes, it reads literally.
`, [
  quiz({
    slug: 'quiz-red-flag-pick',
    prompt: 'Which sentence is most likely to be written down **verbatim as a red flag** in a failure story?',
    options: [
      'I underestimated how long the migration would take.',
      'The data team broke it, so there was nothing I could do.',
      'We rolled back within ten minutes and nobody lost data.',
      'I added a dry-run step so it cannot happen the same way.',
    ],
    answer: 1,
    hints: ['Which sentence says the candidate owns none of it?'],
    explanation: 'Blaming another team and disclaiming any part of the failure is the classic red flag. The underestimate is the candidate owning their part, the rollback is a fact about impact, and the dry-run step is a lesson applied. Those three are evidence in the candidate\'s favour.',
    skills: ['behavioral-signals'],
  }),
  quiz({
    slug: 'quiz-strongest-evidence',
    prompt: 'A candidate is asked about influencing another team. Which sentence is the **strongest** evidence?',
    options: [
      'I am usually good at getting people on board with ideas.',
      'They agreed after I showed 40% of their errors came from it.',
      'We had a lot of meetings and in the end it all worked out fine.',
      'Influence is mostly about trust, so I build it early on.',
    ],
    answer: 1,
    hints: ['Look for an event with a mechanism and an outcome.'],
    explanation: 'The second option is an event: the candidate brought data that mattered to the other team, and the other team agreed. The first and fourth are self-descriptions and principles, and the third hides both the actions and the outcome behind "we" and "worked out".',
    skills: ['behavioral-signals'],
  }),
  reviewEx({
    slug: 'review-red-flag-transcript',
    title: 'Review a failure answer line by line',
    prompt: 'The question was **"Tell me about a time something you owned failed in production."** Flag every line an interviewer would note as a concern, and pick the category for each. Lines that are fine need no flag.',
    diff: transcript(
      'Last spring I owned the release of our new invoice PDF renderer.',
      'Before that I had worked on the billing team for about two years, mostly on the API.',
      'On launch day about 8% of PDFs came out with the totals cut off.',
      'To be fair, the design team never gave us final margins, so that was really on them.',
      'I rolled the renderer back behind its flag within twenty minutes.',
      'Then we fixed it and everything was fine after that.',
      'I added a visual check that renders our 50 biggest invoices before every release.',
      'That check has caught two layout regressions since then.',
    ),
    categories: ANSWER_CATEGORIES,
    issues: [
      { find: 'design team never gave us final margins', category: 'blame', note: 'Pushes the failure onto the design team. Own your part: you shipped without final margins.' },
      { find: 'Then we fixed it and everything was fine', category: 'we-not-i', note: '"We fixed it" hides who did what, at the moment the interviewer is listening for your actions.' },
      { find: 'mostly on the API', category: 'cut', note: 'Background the story does not need; it delays the incident by a sentence.' },
    ],
    hints: ['Three lines need a comment. One shifts responsibility, one hides the actor, and one only delays the story.'],
    explanation: 'The strong lines are the rollback in twenty minutes and the visual check with evidence that it works. The weak ones are typical: a blame sentence ("really on them"), a switch to "we" exactly where the fix happens, and a line of history that adds nothing. Removing those three makes this a strong failure answer.',
    skills: ['behavioral-signals'],
  }),
  calibrateEx({
    slug: 'cal-conflict-answers',
    title: 'Score three conflict answers',
    prompt: 'The question was **"Tell me about a disagreement with a teammate."** Score each answer from 0 to 3 on each dimension.',
    reviewOf: ref(M, 'evidence-and-red-flags', 'int-conflict-round'),
    dimensions: dims('ownership', 'reflection', 'structure'),
    samples: [
      {
        title: 'Answer A',
        text: 'Honestly, I do not really have conflicts. I get on with everyone, and I have always believed that if you communicate well, disagreements simply do not happen. On my last team we had a really healthy culture: retros every two weeks, an open-door policy with our manager, and lots of pairing. Whenever a decision came up we talked it through until we reached consensus, and I think people appreciated that I was always the one keeping things positive and moving forward.',
        scores: [0, 0, 0],
        rationale: 'Long, and avoids the question entirely. There is no event, so there is nothing to score; some interviewers would note it as a concern.',
      },
      {
        title: 'Answer B',
        text: 'A teammate wanted to store order line items as a JSON blob. I wanted a table. I asked what worried him about a table, and it was migration effort. I wrote the migration in an afternoon to show it was small, and we agreed on the table. Two months later finance asked for per-item reports, which would have been painful with JSON. What I took from it: ask for the worry behind a position before arguing with the position. I did the same in a caching debate last month and it was resolved in one meeting.',
        scores: [3, 3, 3],
        rationale: 'First-person actions, a reasoned resolution, a later consequence, and a lesson with evidence it was applied again.',
      },
      {
        title: 'Answer C',
        text: 'There was a disagreement about whether to use feature flags for a release. People had different opinions. Eventually we went with flags, which I had suggested. It went fine. I learned that communication is really important.',
        scores: [1, 1, 2],
        rationale: 'The shape is there (disagreement, decision, result) but the candidate\'s actions are invisible, the result is vague and the lesson is generic.',
      }
    ],
    hints: ['Answer A has no event. What can you score when nothing happened?'],
    explanation: 'Answer A is a common, costly mistake: refusing the premise of a conflict question, at length. Answer C is the median answer interviewers hear, structurally fine and evidence-light. Answer B shows what moves every dimension to 3: you can see the candidate\'s moves, the reasoning, and the lesson used again.',
    skills: ['behavioral-signals'],
  }),
  typedFlashcard({
    slug: 'card-humble-brag',
    front: 'A candidate answers "What is your biggest weakness?" with "I care too much about quality." What is this pattern commonly called? (two words, hyphenated or not)',
    back: 'A **humble-brag**: a strength dressed up as a weakness. Interviewers usually read it as evasive.',
    accept: ['humble-brag', 'humblebrag', 'humble brag'],
    explanation: 'A real weakness with evidence of what you are doing about it scores better than a disguised strength, because it shows self-awareness, which is what the question is testing.',
  }),
  interviewEx({
    slug: 'int-conflict-round',
    title: 'Mock round: a conflict question with follow-ups',
    prompt: 'The interviewer asks: **"Tell me about a time you disagreed with a teammate about a technical decision."** Pick the response that you would actually give at each turn. Your story: a teammate wanted to add a cache to fix a slow orders page; you thought the real cause was a missing index.',
    dimensions: [['ownership', 'Ownership', 1], ['candor', 'Candor', 1], ['reflection', 'Reflection', 0]],
    threshold: 5,
    nodes: {
      opening: { text: 'Go ahead. What was the disagreement?', responses: [
        { text: 'Sam wanted a cache for the slow orders page; I suspected a missing index.', next: 'how', scores: { ownership: 1, candor: 1 } },
        { text: 'There was some debate on the team about performance, which happens a lot.', next: 'vague', scores: { candor: -1 } },
        { text: 'Sam proposed a cache, which honestly showed he had not read the query plan.', next: 'tone', scores: { candor: -1, ownership: -1 } },
      ] },
      vague: { text: 'Can you be more specific? Who disagreed with whom, about what?', responses: [
        { text: 'Sam wanted a cache in front of the orders page; I thought it needed an index.', next: 'how', scores: { candor: 1 } },
        { text: 'It was more of a general feeling that we had different priorities then.', next: 'end', scores: { candor: -1 } },
        { text: 'A few of us had views, and it was resolved by our lead in the end anyway.', next: 'end', scores: { ownership: -1 } },
      ] },
      tone: { text: 'That sounds a bit dismissive of Sam. What was his reasoning?', responses: [
        { text: 'Fair. He had a deadline and a cache was the fastest fix he knew of.', next: 'how', scores: { candor: 2 } },
        { text: 'He did not really have reasoning, he just liked caches for everything.', next: 'end', scores: { candor: -2 } },
        { text: 'I am not sure, we did not discuss it much before the planning meeting.', next: 'how', scores: { candor: 0 } },
      ] },
      how: { text: 'How did you resolve it?', responses: [
        { text: 'I ran EXPLAIN on the query, showed Sam the full scan, and we tried the index.', next: 'result', scores: { ownership: 2 } },
        { text: 'I raised it with our lead and she decided we should go with the index.', next: 'result', scores: { ownership: 0 } },
        { text: 'We talked it through over a couple of days and came to an agreement.', next: 'result', scores: { ownership: -1 } },
      ] },
      result: { text: 'What happened, and would you do anything differently?', responses: [
        { text: 'The page went from 6 s to 300 ms. Next time I would pair with Sam sooner.', scores: { reflection: 2 } },
        { text: 'It worked well. I would not change anything, the outcome was right.', scores: { reflection: -1 } },
        { text: 'It got faster. I learned that it is important to communicate clearly.', scores: { reflection: 0 } },
      ] },
      end: { text: 'Okay, let us move on to the next question.' },
    },
    hints: ['Every turn rewards a concrete, fair, first-person answer.', 'Describing the other person\'s reasoning fairly is part of a good conflict answer.'],
    explanation: 'A passing walk names the disagreement concretely, treats Sam\'s reasoning fairly (a deadline and a familiar fix), shows the candidate\'s own move (running EXPLAIN and sharing it), and ends with a measured result and a specific change. Escalating to the lead is not wrong, but it scores lower for ownership. Vague openings and dismissive comments trigger follow-ups that cost time and points.',
    skills: ['behavioral-signals'],
  }),
  stepsEx({
    slug: 'worked-recover-blame',
    title: 'Worked example: recovering from a blame sentence mid-answer',
    prompt: 'A candidate hears themself say a red-flag sentence. Follow how they recover without restarting the story.',
    steps: [
      {
        text: 'Mid-answer, the candidate says: *"...and honestly the QA team should have caught it."* They notice the interviewer writing.',
        question: 'What is the best next move?',
        options: [
          'Keep going and hope it was not noted',
          'Add more detail on how QA missed it',
          'Correct it at once and name their own part',
          'Apologise and restart the whole story from the top',
        ],
        answer: 2,
      },
      {
        text: 'They correct it in one breath: *"Actually, that is not fair. I shipped it without a test for that path, so it was mine to catch."* Restarting wastes time; adding detail about QA deepens the hole; hoping it was missed ignores that red flags are written verbatim.',
        question: 'What should the next sentence be about?',
        options: [
          'What they did to fix it and prevent it',
          'Why QA processes are often weak',
          'How common such bugs are across the industry',
          'Their good record before this bug',
        ],
        answer: 0,
      },
      {
        text: 'They move straight to their actions: *"I added the missing test, then a check that every new endpoint has a test for its error path. We have had no repeats in four months."* The correction plus a concrete fix often reads better than a story that never slipped, because it shows self-awareness under pressure.',
      },
    ],
    hints: ['A quick, honest correction beats both silence and a restart.'],
    explanation: 'Correct the sentence briefly, take your share of the responsibility, and move to actions and evidence. Interviewers note the recovery as well as the slip.',
    skills: ['behavioral-signals'],
  }),
  matchEx({
    slug: 'match-red-flag-reason',
    prompt: 'Match each phrase heard in an answer with why it worries an interviewer.',
    pairs: [
      ['"That was really on the PM."', 'Suggests they will blame their next team'],
      ['"My biggest weakness is that I work too hard."', 'Dodges the self-awareness question'],
      ['"I basically designed the whole platform."', 'Invites follow-ups the claim may not survive'],
      ['"My old company was a mess, honestly."', 'Disparages a former employer'],
      ['"We all agreed, so there was no conflict."', 'Avoids the question that was asked'],
    ],
    hints: ['Each phrase fails a different test: ownership, self-awareness, honesty, professionalism, relevance.'],
    explanation: 'Red flags matter because each predicts a behaviour on the job: blaming, avoiding feedback, overstating, speaking badly of colleagues, or not engaging with hard questions.',
  }),
  calibrateEx({
    slug: 'cal-weakness-answers',
    title: 'Score three "biggest weakness" answers',
    difficulty: 1,
    prompt: 'The question was **"What is a real weakness of yours, and what are you doing about it?"** Score each answer.',
    dimensions: dims('candor', 'reflection'),
    samples: [
      {
        title: 'Answer A',
        text: 'I tend to say yes to too many small requests, and my own project slips. Last quarter my reporting feature shipped two weeks late because of it. Now I keep requests in a list and batch them on Thursdays, and I tell people that. This quarter I have hit both of my dates.',
        scores: [3, 3],
        rationale: 'A real weakness, a real cost, a specific change and evidence the change works.',
      },
      {
        title: 'Answer B',
        text: 'Honestly I am a perfectionist. I just care a lot about getting things right, sometimes more than others on the team do.',
        scores: [0, 0],
        rationale: 'A humble-brag that also takes a swipe at the team. No weakness, no change.',
      },
      {
        title: 'Answer C',
        text: 'Public speaking is not my strong point. I get nervous in big meetings. I am working on it.',
        scores: [2, 1],
        rationale: 'Honest and plausible, but "working on it" gives nothing specific.',
      },
    ],
    hints: ['Candor is about whether it is a real weakness; reflection is about what they are doing and whether it works.'],
    explanation: 'The weakness question tests self-awareness. A real weakness with a cost and a concrete, working change (Answer A) beats a vague honest one (C), and both beat a disguised strength (B).',
    skills: ['behavioral-signals'],
  }),
]);

export default module_(M, 'How Behavioral Rounds Are Scored', [theScorecard, redFlags]);
