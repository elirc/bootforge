import specifying from './71-ai-assisted-dev/specifying.mjs';
import reviewing from './71-ai-assisted-dev/reviewing.mjs';
import verifying from './71-ai-assisted-dev/verifying.mjs';
import steering from './71-ai-assisted-dev/steering.mjs';
import hygiene from './71-ai-assisted-dev/hygiene.mjs';
import practiceLab from './71-ai-assisted-dev/practice-lab.mjs';

export default {
  id: 'ai-assisted-dev',
  order: 71,
  track: 'tooling',
  title: 'Working with AI Coding Assistants',
  description:
    'Stay accountable for every line you merge when an assistant writes the first draft: turn vague asks into checkable briefs, review generated diffs against the stated ask (off-by-one paging, invented APIs, swallowed errors, missing tenant scopes, hollow tests), write the test that exposes the bug, keep changes small and steerable, and handle secrets, licences, suggested packages and untrusted content responsibly. Tool-agnostic; every bug symptom is proven by a real run.',
  modules: [specifying, reviewing, verifying, steering, hygiene, practiceLab],
};
