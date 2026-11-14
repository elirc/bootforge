import { writtenEx } from '../_lib.mjs';

// Explain-back (wave 15, README §3 core template): one short written item per core lesson, marked core.
// The learner writes 2-3 sentences in their own words, then checks them against 2-3 rubric bullets.
// Shared by courses 1-3 (js-fundamentals, arrays-objects, functions-deep).
export function explainBack({ slug = 'explain-back', title, prompt, rubric, model, explanation, skills, hints }) {
  if (!Array.isArray(rubric) || rubric.length < 2 || rubric.length > 3) throw new Error(`explainBack ${slug}: give 2-3 rubric items`);
  if (model.length < 180 || model.length > 380) throw new Error(`explainBack ${slug}: model answer is ${model.length} chars; aim for 200-350`);
  return writtenEx({
    slug,
    title,
    prompt: `${prompt}\n\nAnswer in 2–3 sentences in your own words, without looking back at the lesson. Then compare your answer with the checklist.`,
    starter: '',
    solution: model,
    rubric: rubric.map(([id, label]) => ({ id, label })),
    difficulty: 2,
    tier: 'core',
    hints: hints ?? ['Explain it as you would to a colleague who has never seen this: what happens, and why it matters.'],
    explanation,
    ...(skills ? { skills } : {}),
  });
}
