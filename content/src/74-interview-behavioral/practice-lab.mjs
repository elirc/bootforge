import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { text } from './_local.mjs';

// ---------- Recall deck ----------

const recall = lesson('recall-deck', 'Recall Deck', `
## Studying with flashcards

Flashcards practise **retrieval**: pulling an idea out of memory, which strengthens it far more than re-reading. In this course most of what you need under pressure is structure: the parts of a STAR story, the parts of a project tour, the four-part "why not X?" answer, the five parts of a failure story, the moves of an influence story. If you have to think about the structure, you cannot think about the story.

Some cards ask you to **type** a short answer before flipping; those are graded. The rest are self-rated: answer out loud first, then flip and rate honestly.

### Worked example

Front: *"What are the five parts of a failure answer?"* Before flipping, say them, then say them again for one of **your** stories:

~~~text
Structure          My story
What happened      Duplicate invoice emails to 400 customers
My part            Retried without reading the provider's errors
Immediate fix      Paused the job, sent an apology
Systemic change    Idempotency keys, a review question
Evidence           No duplicates in six months
~~~

The left column is the card; the right column is what makes the card earn its place. If you can do the left but not the right, your structure is fine and your story bank is not.

### Common mistakes

- Flipping first and deciding you "knew it".
- Reciting the structure without applying it to one of your stories.
- Rating generously, so the cards you actually miss stop coming back.
- Memorising the wording of the card instead of the idea.
`, [
  typedFlashcard({
    slug: 'card-lab-car',
    front: 'CAR is a compact version of STAR. What does the C stand for? (one word)',
    back: '**Context**: the Situation and Task folded into one short opener. Then Action and Result.',
    accept: ['context'],
    explanation: 'CAR keeps the setup to one or two sentences, which is its main advantage for a two-minute answer.',
  }),
  typedFlashcard({
    slug: 'card-lab-four-levels',
    front: 'A common behavioral scorecard rates each competency on a scale with no middle score. How many levels does it usually have? (a number)',
    back: '**Four**: strong no, no, yes, strong yes. Without a midpoint, the interviewer must lean one way and justify it from the notes.',
    accept: ['4', 'four'],
    explanation: 'The missing midpoint is why thin evidence so often becomes a "no": an interviewer who cannot cite notes cannot justify a "yes".',
  }),
  flashcard({
    slug: 'card-lab-tour-parts',
    front: 'What are the seven parts of a five-minute project tour?',
    back: 'Problem and users; constraints (with numbers); architecture (one request through three to six boxes); your part; one key decision with a rejected alternative; results; what you would change.',
    explanation: 'The constraints come before the architecture because they explain it: a 30-second timeout is why there is a worker.',
  }),
  flashcard({
    slug: 'card-lab-why-not',
    front: 'What are the four parts of an answer to "Why not X?"',
    back: 'Acknowledge what X does well; name the constraint at the time; state the trade-off you accepted and how you mitigated it; give the revisit trigger that would make you choose X today.',
    explanation: 'Step one stops you sounding defensive; steps two to four stop you folding.',
  }),
  flashcard({
    slug: 'card-lab-failure-parts',
    front: 'What are the five parts of a failure answer?',
    back: 'What happened and its cost; your part in it; the immediate fix; the systemic change; evidence the change worked.',
    explanation: '"I will be more careful" is not a systemic change; a check, a test or a process step is.',
  }),
  flashcard({
    slug: 'card-lab-influence-moves',
    front: 'List the influence-without-authority moves, roughly in the order you would use them.',
    back: 'Understand their constraint; bring evidence that matters to them; write it down (an RFC); lower the cost of saying yes; find allies; escalate cleanly as a last resort.',
    explanation: 'Interviewers listen for these moves because each is a skill. Escalation alone shows none of them.',
  }),
  flashcard({
    slug: 'card-lab-pushback',
    front: 'The interviewer says "That sounds like your lead\'s decision, not yours." How do you answer?',
    back: 'Agree with what is true ("She made the final call"), then state your specific part with a fact ("My benchmark showed prices would be 10 minutes stale"). Never inflate your role to win the exchange.',
    explanation: 'Pushback tests candor. A precise split of credit makes your part believable.',
  }),
  typedFlashcard({
    slug: 'card-lab-commit',
    front: 'You lost an argument about a design and then built it as decided, fully. Which three-word phrase names this? (disagree and ...)',
    back: '**Disagree and commit.**',
    accept: ['disagree and commit', 'commit'],
    explanation: 'Interviewers ask for a disagreement you lost to see whether you can raise a concern and then support the decision without relitigating it.',
  }),
]);

// ---------- Parsons ----------

const parsons = lesson('parsons', 'Parsons Problems', `
## Studying with Parsons problems

A Parsons problem gives you the right sentences in the wrong order, plus a distractor. In this course the order is often the lesson: an answer that leads with the setup instead of the headline, or with your argument instead of the other side's constraint, scores lower even when every sentence is true.

Before dragging, say what must come first and why. Then look for **connectives** that point backwards ("Given that", "After that restore", "So"): each tells you what the sentence depends on.

### Worked example

A drill-down answer to *"Why a summary table and not an index?"* arrives shuffled:

~~~text
b  So I added an hourly summary table.
d  If finance ever needs it live, I would revisit.
a  An index alone left it at 8 seconds.
c  That makes it up to an hour stale; finance accepted.
x  To go back to the beginning, the system was built in 2018.
~~~

"So" in (b) needs a reason, which is (a), so (a) comes first. "That" in (c) refers to the summary table, so (c) follows (b). The trigger (d) refers to the staleness, so it goes last. Line (x) restarts the story: it is the distractor.

### Common mistakes

- Ordering by what sounds natural to you instead of by what each sentence depends on.
- Keeping the distractor because it is true. True is not the test; useful to the interviewer is.
- Putting your argument before the other side's view in influence and conflict stories.
- Forgetting that a follow-up answer starts with the direct answer, not with background.
`, [
  parsonsEx({
    slug: 'parsons-lab-drill-down',
    title: 'A drill-down answer',
    prompt: 'The interviewer asks *"Why a summary table and not just an index?"* Arrange the answer: why the index was not enough, what you did instead, its cost, and when you would revisit. Leave out the sentence that does not belong.',
    lines: [
      'An index alone left the report at 8 seconds, because it still aggregated 2 million rows.',
      'So I added an hourly summary table that the report reads instead of the raw rows.',
      'That makes the report up to an hour stale, which finance accepted because they run it daily.',
      'If they ever need it live, I would replace that hourly refresh with counters updated on each write.',
    ],
    distractors: ['To go back to the beginning, our reporting system was first built in 2018.'],
    hints: ['"So" follows a reason; "That" refers to the summary table; "that hourly refresh" refers to the cost.'],
    explanation: 'A drill-down answer starts with the direct reason, then the decision, its cost and the trigger. The distractor restarts the story, which is the most common way to waste a follow-up.',
  }),
  parsonsEx({
    slug: 'parsons-lab-weakness',
    title: 'A real weakness',
    prompt: 'Arrange the answer to "What is a real weakness of yours?": the weakness, what it cost, the change, the evidence. Leave out the sentence that does not belong.',
    lines: [
      'I tend to say yes to small requests from other teams, and my own work slips.',
      'Last quarter that cost me two weeks on our reporting feature, which shipped late.',
      'Since then I batch those requests on Thursdays and tell people when to expect an answer.',
      'With that batching in place, I have hit both of my delivery dates this quarter.',
    ],
    distractors: ['I think it comes from caring too much about helping people, honestly.'],
    hints: ['"That" cost refers to the weakness; "that batching" refers to the change.'],
    explanation: 'A real weakness, its cost, a concrete change and evidence it works. The distractor turns the weakness back into a virtue, which is the humble-brag interviewers discount.',
  }),
  parsonsEx({
    slug: 'parsons-lab-pushback',
    title: 'Answering pushback on credit',
    prompt: 'The interviewer says *"It sounds like your manager set up the rotation, not you."* Arrange the reply: grant what is true, state your part, give the evidence, end with the outcome. Leave out the sentence that does not belong.',
    lines: [
      'He approved it and announced it to the team, that is true.',
      'My part was the proposal, after I tracked where the pages were going.',
      'Those numbers showed 40 pages a month landing on the same two people.',
      'With the rotation in place, nobody has taken more than 8 pages in a month since.',
    ],
    distractors: ['Honestly he was not very involved; I drove the whole thing myself.'],
    hints: ['"Those numbers" points back to the tracking in the second sentence.'],
    explanation: 'Grant, part, evidence, outcome. The reply is candid about the manager\'s role and specific about the candidate\'s. The distractor inflates the role, which the next question would test.',
  }),
  parsonsEx({
    slug: 'parsons-lab-scope-story',
    title: 'A story with senior scope',
    prompt: 'Arrange the senior-level story: the problem you noticed, the proposal, how you got agreement, what you built, the adoption. Leave out the sentence that does not belong.',
    lines: [
      'Reviewing a pull request, I noticed three teams were each building their own CSV export.',
      'I wrote a one-page proposal for a single streaming export that all three could share.',
      'The other two leads agreed after I showed their versions would time out on our largest tenants.',
      'With their agreement, I built the core and paired with each team on its first integration.',
      'All three products now use that export, and it handles files of 2 million rows.',
    ],
    distractors: ['My manager assigned me the export ticket at the start of the quarter.'],
    hints: ['"The other two leads" depends on the proposal; "With their agreement" depends on the leads agreeing.'],
    explanation: 'Noticing the duplicated work, proposing, persuading, building and adoption are the senior signals in order. The distractor turns it back into a task that was handed down, which contradicts the first line.',
  }),
]);

// ---------- Fill in the blanks ----------

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Studying with completion problems

A completion problem removes the decisive words from a sentence you should be able to produce. Here, the blanks sit on the numbers and terms that keep an answer on track: how long two minutes is, where the time goes, which signal a detail shows.

Read the whole sentence first. Decide what the blank must do, then the word. Check your answer by reading the sentence aloud with it in place.

### Worked example

~~~text
A two-minute answer is about ___ words, and the ___ should take more than half of it.
~~~

The first blank needs a number: speaking rate times time. At 130-160 words a minute, two minutes is roughly 260-320 words, so "300" fits. The second blank is the part that gets scored, which is the Action. Reading it back: "A two-minute answer is about 300 words, and the action should take more than half of it." That is the rule you will use to check every draft.

### Common mistakes

- Filling a blank from memory of the wording rather than from the idea.
- Confusing Situation and Task, or Result and Learning.
- Writing a synonym that changes the meaning ("score" where "signal" or "competency" is meant).
- Not reading the completed sentence back.
`, [
  fillEx({
    slug: 'fill-lab-word-budget',
    mode: 'text',
    prompt: 'Complete the time budget for a first telling.',
    template: 'A two-minute answer is about ___ words. Open with a one-sentence ___, keep the setup to about 25 seconds, and give the ___ more than half the time.',
    blanks: [['300', 'three hundred', '250-300', '300 words'], ['headline'], ['action', 'actions']],
    hints: ['Speaking rate is about 150 words a minute.'],
    explanation: '300 words, a headline first, and most of the time on actions: three checks you can run on any written draft.',
  }),
  fillEx({
    slug: 'fill-lab-debrief',
    mode: 'text',
    prompt: 'Complete the description of how behavioral answers are judged.',
    template: 'People in the debrief never heard you; they only read the interviewer\'s ___. A vivid impression that leaves nothing specific to write down is worth ___ there.',
    blanks: [['notes'], ['nothing', 'little', 'very little']],
    hints: ['What travels from the room to the debrief?'],
    explanation: 'The notes are the only thing that reaches the debrief, which is why concrete actions and numbers matter more than tone.',
  }),
  fillEx({
    slug: 'fill-lab-tour',
    mode: 'text',
    prompt: 'Complete the advice for presenting architecture in a deep dive.',
    template: 'Trace one main ___ through three to six boxes. State the ___ before the boxes, because they explain why each box exists. If you did not build a box, say who ___ it and what it meant for your part.',
    blanks: [['request', 'user request', 'flow'], ['constraints', 'constraint', 'limits'], ['owned', 'built', 'ran']],
    hints: ['The second blank holds the numbers: scale, deadline, team size.'],
    explanation: 'One request keeps the map small, constraints justify it, and honest ownership of each box keeps the follow-ups safe.',
  }),
  fillEx({
    slug: 'fill-lab-mentoring',
    mode: 'text',
    prompt: 'Complete the rule for mentoring stories.',
    template: 'Name a specific ___ and their goal, show help that ___ over time, and end with evidence of what they can now do ___.',
    blanks: [['person'], ['decreased', 'decreases', 'reduced', 'shrank', 'lessened'], ['alone', 'themselves', 'independently', 'on their own', 'by themselves']],
    hints: ['Growth shows when the help is no longer needed.'],
    explanation: 'Deliberate mentoring hands over responsibility in steps. The evidence is the person doing it without you.',
  }),
]);

// ---------- Spot the bug ----------

const spot = lesson('spot-the-bug', 'Spot the Weak Line', `
## Studying by finding the weak line

Each item shows a short answer and the note an interviewer wrote about it. Your job is to find the **one line** that caused the note. This trains the skill you need when you review your own drafts: reading each sentence the way a scorer would.

Work from the note. It names a symptom ("unclear what the candidate did", "humble-brag", "claim collapsed under follow-up"). Then test each line: would removing or fixing this line make the note go away?

### Worked example

Note: *"Result not credible: very precise figure with no method."*

~~~text
1  Product search was slow for large catalogues.
2  I found every search re-sorted the catalogue in memory.
3  I moved the sort into the database with an index.
4  Latency improved by exactly 61.8% for all merchants.
5  I now check where sorting happens before optimising.
~~~

Only line 4 has a figure, and nothing in the answer says how it was measured. The fix: round it and give the source ("from about 2 seconds to under 800 ms, from our APM dashboard"). Lines 1-3 and 5 could be weaker and the note would not change, which is how you know line 4 is the cause.

### Common mistakes

- Clicking the line that sounds worst in general rather than the one that causes **this** note.
- Picking a line that is a symptom of the problem rather than its cause.
- Ignoring the note and judging the answer from scratch.
- Assuming the weak line is always the last one.
`, [
  spotEx({
    slug: 'spot-lab-precision',
    format: 'pr-review',
    title: 'The number that will not survive a follow-up',
    prompt: 'Interviewer\'s note: *"Result not credible: very precise figure with no method; could not explain it when asked."* Click the line.',
    code: text(
      'Our product search was slow for merchants with large catalogues.',
      'I found that every search re-sorted the whole catalogue in memory.',
      'I moved the sort into the database with an index on name and price.',
      'Search latency improved by exactly 61.8% across all merchants.',
      'I now check where sorting happens before I optimise anything else.',
    ),
    bugLines: [4],
    hints: ['Which line contains a figure, and what does the answer say about how it was measured?'],
    explanation: 'Line 4 is a suspiciously precise figure with no method. A rounded figure with its source ("from about 2 seconds to under 800 ms on our dashboard") is both honest and defensible.',
    skills: ['story-structure'],
  }),
  spotEx({
    slug: 'spot-lab-bank-tag',
    format: 'pr-review',
    title: 'The mis-tagged story',
    prompt: 'A candidate tagged five stories as **failure** stories. A mock interviewer said one of them *"is not your failure; you were not involved in the decision."* Click that story.',
    code: text(
      '1. My config change disabled logins for ten minutes; I rolled it back and added a staging gate.',
      '2. I estimated a report at two weeks and it took five; the customer renewal was delayed.',
      '3. Leadership cancelled our mobile app after three months; the team was disappointed.',
      '4. My cleanup job deleted 2,000 drafts customers needed; I restored them from backup.',
      '5. I shipped a timezone bug that put 1,200 bookings on the wrong day for Australian users.',
    ),
    bugLines: [3],
    hints: ['In which story did the candidate make none of the decisions?'],
    explanation: 'A leadership cancellation is disappointing but it is not the candidate\'s failure, so there is nothing to own. The other four each have the candidate as the cause, which is what a failure question needs.',
    skills: ['story-structure'],
  }),
  spotEx({
    slug: 'spot-lab-bluff',
    format: 'pr-review',
    title: 'The bluff in a deep dive',
    prompt: 'Interviewer\'s note on a project tour: *"Made a confident claim about the queue that is not true of most queues; did not own that part."* Click the line.',
    code: text(
      'Uploads go to object storage, and the API records an import row and queues a job.',
      'The platform team ran the queue; I owned the worker and the row validation.',
      'The queue guarantees exactly-once delivery, so the worker never sees a job twice.',
      'The worker commits every 1,000 rows, so one bad row does not fail the whole file.',
      'Imports of 5,000 rows now take about 40 seconds.',
    ),
    bugLines: [3],
    hints: ['Most queues promise at-least-once delivery.'],
    explanation: 'Line 3 claims exactly-once delivery for a queue the candidate did not run. Most queues deliver at least once, which is why workers are made safe to repeat. Saying "the platform team ran it; it is at-least-once, so the worker checks the import status first" would have been honest and stronger.',
    skills: ['architecture-decisions'],
  }),
  spotEx({
    slug: 'spot-lab-influence',
    format: 'pr-review',
    title: 'The move that is not influence',
    prompt: 'Interviewer\'s note on an influence story: *"Got the outcome through authority, not persuasion; no evidence of influencing the other team directly."* Click the line.',
    code: text(
      'The data team\'s nightly export locked our orders table for about 20 minutes.',
      'Their lead said they had no time to change it before the quarter ended.',
      'So I asked my director to tell their director that it had to move.',
      'The job was moved to read from the replica the following week.',
      'Failed nightly checkouts dropped from about 40 to zero.',
    ),
    bugLines: [3],
    hints: ['Which line replaces persuasion with someone else\'s authority?'],
    explanation: 'Line 3 is escalation as the first and only move. It worked, but it shows no influence skill. A stronger story would understand the "no time" constraint, show the 40 failed checkouts, and lower the cost by offering the replica change as a pull request.',
    skills: ['senior-signals'],
  }),
]);

// ---------- Matching ----------

const matching = lesson('matching', 'Matching', `
## Studying with matching

Matching builds the associations you need in the first second of a question: which competency it probes, which story to reach for, which follow-up is coming. Speed matters in a live round, and these links are what make it possible.

Do the pairs you are sure of first, then use elimination for the rest. Afterwards, look at any pair you hesitated on and say *why* it belongs where it does.

### Worked example

Left: *"Tell me about a time you had to make progress without a clear spec."*

~~~text
Key phrase           Points to
"without a clear spec" -> ambiguity (missing information)
"not your job"         -> ownership (responsibility)
"nobody asked"         -> ownership
"without all the facts"-> ambiguity
~~~

A tempting wrong match is "ownership", because ambiguity stories often show ownership too. The table resolves it: ownership questions ask about responsibility, ambiguity questions ask about missing information. Naming that difference out loud is what makes the match stick.

### Common mistakes

- Matching on a shared word rather than on meaning.
- Stopping once the dropdowns are filled, without explaining the hesitant ones.
- Treating the pairs as trivia. Each one is a decision you will make live, under time pressure.
- Not connecting the pairs to your own story bank.
`, [
  matchEx({
    slug: 'match-lab-story-for-question',
    prompt: 'Match each question to the story from this bank that fits it best.',
    pairs: [
      ['"Tell me about a time you failed."', 'My config change disabled logins for ten minutes'],
      ['"Tell me about a time you convinced another team."', 'Getting payments to add backoff to their client'],
      ['"Tell me about a time you helped someone grow."', 'Pairing with Ravi until he designed schemas alone'],
      ['"Tell me about a time the requirements were unclear."', 'Scoping "make reports faster" to three slow reports'],
      ['"Tell me about a disagreement with a colleague."', 'The signup wizard debate settled by an A/B test'],
    ],
    hints: ['Look for the key phrase in each question first.'],
    explanation: 'This is the lookup your story bank exists for: question, competency, story, in a second.',
  }),
  matchEx({
    slug: 'match-lab-budget',
    prompt: 'Match each part of a two-minute answer to its rough share of the time.',
    pairs: [
      ['Headline', 'About 5-10 seconds'],
      ['Situation and Task', 'About 20-30 seconds'],
      ['Actions', 'About 60-75 seconds'],
      ['Result', 'About 15-20 seconds'],
    ],
    hints: ['The Action takes the most time; the headline the least.'],
    explanation: 'The budget puts most of the time on the scored part. If your Situation runs longer than your Actions, the story needs trimming.',
  }),
  matchEx({
    slug: 'match-lab-downlevel',
    prompt: 'Match each pattern in a senior candidate\'s stories to the signal it fails to show.',
    pairs: [
      ['Every story is a ticket they were handed', 'Scope and finding the problem'],
      ['Every project went exactly to plan', 'Anticipating and handling risk'],
      ['Other teams appear only as blockers', 'Influence without authority'],
      ['Juniors are mentioned but never named', 'Growing others'],
    ],
    hints: ['Each pattern removes one row of the leveling table.'],
    explanation: 'These are the most common reasons a senior candidate\'s behavioral evidence lands at mid level: the stories may be true and well told, but they do not contain the senior signals.',
  }),
  matchEx({
    slug: 'match-lab-why-not-part',
    prompt: 'Match each sentence from a "why not WebSockets?" answer to its part of the four-part frame.',
    pairs: [
      ['WebSockets would show progress instantly.', 'Acknowledge'],
      ['Imports take a minute and our load balancer did not support long-lived connections.', 'Constraint'],
      ['Polling every 3 seconds adds a few requests per import, which is nothing at our volume.', 'Trade-off accepted'],
      ['If we needed live updates elsewhere, I would revisit WebSockets or SSE.', 'Revisit trigger'],
    ],
    hints: ['The trigger is the condition for changing your mind.'],
    explanation: 'Recognising each part makes it easy to notice which one your own answer is missing, usually the trigger.',
  }),
]);

// ---------- Worked examples ----------

const worked = lesson('worked-examples', 'Worked Examples', `
## Studying with worked examples

A worked example shows an expert's answer one step at a time, and asks you to predict the next step before it is revealed. Predicting is what makes it work: you compare your judgement with the expert's at every step instead of reading passively.

The examples here run across the whole course: choosing a story for a question, shaping it, surviving a follow-up, and checking its level. Before revealing each step, answer the checkpoint out loud and say why.

### Worked example

Question: *"Tell me about a time you made a decision without all the information."*

~~~text
Step 1  Story     Scoping a vague "make reports faster" request
Step 2  Headline  "I turned a vague request into fixing the three
                   reports that caused 80% of the wait."
Step 3  Follow-up "How did you know which three?"
Step 4  Answer    "I ranked reports by total wait time from a
                   month of request logs."
~~~

Step 1 picks the ambiguity story from the bank. Step 2 compresses it into one sentence with the result. Step 3 predicts the question the headline makes inevitable ("which three?"), and step 4 is the prepared answer. Each step depends on the one before, which is why the order of preparation matters.

### Common mistakes

- Revealing the next step before committing to a prediction.
- Treating a wrong prediction as failure rather than as the most useful moment of the exercise.
- Reading the steps without applying them to one of your own stories afterwards.
- Skipping the final step, where the finished answer shows how the pieces fit together.
`, [
  stepsEx({
    slug: 'worked-lab-full-answer',
    title: 'From question to finished answer',
    prompt: 'Prepare one answer from the question to the likely follow-up.',
    steps: [
      {
        text: 'The question: *"Tell me about a time you had to make a decision without all the information."* The bank has: a flaky-test cleanup (ownership), scoping a vague "make reports faster" request (ambiguity), and the signup wizard debate (conflict).',
        question: 'Which story fits best?',
        options: ['The flaky-test cleanup', 'Scoping the vague report request', 'The signup wizard debate', 'Any of them, told the same way'],
        answer: 1,
      },
      {
        text: 'The report request was ambiguous by definition: nobody knew which reports were slow or why. Headline: *"This is about the time I turned \'make reports faster\' into fixing the three reports that caused 80% of the wait."*',
        question: 'What is the most likely first follow-up?',
        options: [
          'How did you know which three reports to fix first?',
          'Which charting library did the reports use then?',
          'How many people were on your team at that time?',
          'Did you enjoy working on the reporting code?',
        ],
        answer: 0,
      },
      {
        text: 'The decision rested on a choice of which reports, so the interviewer will check how it was made. Prepared answer: *"I ranked every report by total wait time across all users for a month, from the request logs; three of forty accounted for 80%."*',
        question: 'What should the candidate prepare next?',
        options: [
          'The cost of ignoring the other 37 reports',
          'A longer version of the whole story',
          'A list of every report in the system',
          'The history of the reporting module',
        ],
        answer: 0,
      },
      {
        text: 'The obvious challenge is "what about the other 37?". Prepared: *"I told the PM which reports we were leaving and why; two customers asked about one of them later, so it went into the next quarter."* The answer now has a story, a headline, a decision method, its cost and what happened next.',
      },
    ],
    hints: ['Each step prepares for the question the previous step makes inevitable.'],
    explanation: 'Preparing an answer means preparing its follow-ups. The decision method and its cost are where an ambiguity story is actually scored.',
    skills: ['story-structure'],
  }),
  stepsEx({
    slug: 'worked-lab-calibrate-self',
    title: 'Scoring your own draft',
    prompt: 'Score a draft against the rubric the way an interviewer would, then fix the lowest dimension.',
    steps: [
      {
        text: 'Draft: *"Our checkout had intermittent 500s. I dug into the logs, found a connection-pool limit, and raised it from 10 to 50. Errors stopped. I learned to check pool sizes."* Score it from 0 to 3 on structure, ownership, impact and reflection.',
        question: 'Which dimension is weakest?',
        options: ['Structure', 'Ownership', 'Impact', 'Reflection'],
        answer: 2,
      },
      {
        text: 'Structure (2) and ownership (3) are fine. Reflection (2) is specific but untested. Impact is the weakest (1): "errors stopped" says nothing about how many errors, for whom, or for how long.',
        question: 'Which rewrite of the result is strongest?',
        options: [
          'Errors completely stopped and everyone was very happy',
          'Checkout 500s went from ~200 a day to none for a month',
          'It was a big improvement for the whole company overall',
          'Errors stopped, and I got a lot of thanks from the team',
        ],
        answer: 1,
      },
      {
        text: '"About 200 a day to none for a month" is measured and lasting. One more upgrade: why 50? *"I picked 50 because the database allowed 200 connections across four app servers."* That one clause moves ownership from "did a fix" to "made a reasoned decision".',
      },
    ],
    hints: ['Score every dimension before fixing any of them.'],
    explanation: 'Scoring your own draft dimension by dimension shows where a small edit buys the most. Impact is the most common weak dimension, and it is usually fixed with one sentence.',
    skills: ['story-structure'],
  }),
  stepsEx({
    slug: 'worked-lab-why-not',
    title: 'Preparing the obvious "why not X?"',
    prompt: 'A candidate prepares for the alternative an interviewer is most likely to raise about their design.',
    steps: [
      {
        text: 'The design: usage counters updated every minute by a worker, instead of counting events when the dashboard loads.',
        question: 'Which "why not X?" is an interviewer most likely to ask?',
        options: [
          'Why not just count the events at read time?',
          'Why not write the worker in a different language?',
          'Why not use a different cloud provider entirely?',
          'Why not let customers count usage themselves?',
        ],
        answer: 0,
      },
      {
        text: 'Counting at read time is the simpler, exact alternative, so it is the natural challenge. The candidate drafts: *"Counting at read time is simpler and exact."* That is the acknowledgement.',
        question: 'What comes next?',
        options: [
          'The constraint: the largest tenant\'s count took 20 s',
          'A statement that read-time counting never scales',
          'The name of the database that was being used',
          'An apology for the extra complexity it added',
        ],
        answer: 0,
      },
      {
        text: 'The constraint grounds the choice: *"Our largest tenant had 30 million events a month; counting took 20 seconds and the dashboard had to load in under one."* Then the cost and mitigation: *"Counters lag up to a minute and can drift, so a nightly recount alerts on any drift."* Then the trigger: *"For hard usage limits I would need exact numbers, so I would update a running total in the same transaction as each event."*',
      },
    ],
    hints: ['The most likely "why not" is the simplest alternative.'],
    explanation: 'For each key decision, the simplest alternative is the "why not X?" you will hear. Preparing the four parts for it takes five minutes and covers most deep-dive pushback.',
    skills: ['architecture-decisions'],
  }),
  stepsEx({
    slug: 'worked-lab-level-check',
    title: 'Checking a story\'s level',
    prompt: 'A candidate for a senior role checks whether a story carries senior signals.',
    steps: [
      {
        text: 'The story: *"I was given the ticket to add audit logging. I logged every write with the user and the change, added tests, and shipped in three weeks. Compliance was happy."*',
        question: 'At what level does this story currently read?',
        options: [
          'Senior: compliance work is high stakes',
          'Mid: an owned task, done well, with a vague result',
          'Below mid: it has no structure at all',
          'Cannot be judged without the code',
        ],
        answer: 1,
      },
      {
        text: 'It is an owned, assigned task with a soft result. The candidate asks what else happened. Two true details come back: they noticed the audit table would grow by 50 GB a month and proposed partitioning before launch, and they got the support team to use the log to answer "who changed this?" tickets.',
        question: 'Which signals do those details add?',
        options: [
          'Anticipating risk, and impact beyond the team',
          'Growing others, and handling conflict',
          'Technical depth only; nothing about level',
          'None, because they were not in the ticket',
        ],
        answer: 0,
      },
      {
        text: 'Planning for 50 GB a month is anticipating risk; support using the log is impact beyond the team (and the result: "who changed this?" tickets went from a day to minutes). The senior telling includes both. Influence and growing others are still missing, so the candidate pairs this story with their mentoring story in senior loops.',
      },
    ],
    hints: ['Look for who else the work affected and what risk was designed out.'],
    explanation: 'A story\'s level comes from what it shows, not from the project\'s importance. Checking it against the leveling table finds true details worth telling and shows which other story must cover the remaining signals.',
    skills: ['senior-signals'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
