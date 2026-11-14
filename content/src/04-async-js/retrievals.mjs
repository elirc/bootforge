import { quiz, retrieve } from '../_lib.mjs';

// Retrieval openers (owner rule, A-12): a lesson that builds on an idea owned by an earlier course opens with an
// item that re-asks it, labelled "Retrieve", before teaching its own angle.

const OPENERS = {
  'callbacks-to-promises': [
    retrieve('functions-deep/higher-order/callback-contract', quiz({
      slug: 'quiz-who-calls-back',
      title: 'Who calls the callback',
      prompt: 'From course 3: `readFile(path, (err, data) => { ... })`. Who decides when the arrow function runs, and what it receives?',
      options: [
        '`readFile` calls it once, with an error or the data',
        'Your code calls it right after `readFile` returns',
        'JavaScript calls it with no arguments when idle',
        'It runs at once; `readFile` then waits on its result',
      ],
      answer: 0,
      hints: ['You hand the function over; you never call it yourself.'],
      explanation:
        'Inversion of control: `readFile` owns the callback and calls it when the file is read, passing `(err, data)` by the error-first convention. Functions Deep Dive owns this contract; this lesson wraps it in a promise, which settles exactly once.',
    })),
  ],
};

export function withOpeners(lesson) {
  const items = OPENERS[lesson.id];
  if (!items) throw new Error(`no retrieval openers for ${lesson.id}`);
  return { ...lesson, exercises: [...items, ...lesson.exercises] };
}
