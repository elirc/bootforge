// Local authoring helpers for course 74 "Behavioral & Project Deep-Dive Interviews".
// Nothing here runs learner code: the course is calibration, scripted follow-ups, transcript review and
// self-assessed written drafts. The rubric shapes below are a common pattern, not any company's real scorecard.

export const COURSE = 'interview-behavioral';
export const ref = (moduleId, lessonId, slug) => `${COURSE}/${moduleId}/${lessonId}/${slug}`;

/** Join lines of a transcript or story card for spot-the-line exercises. */
export const text = (...lines) => lines.join('\n');

/**
 * A transcript for reviewEx. Without an @@ header the whole text is one hunk, and every line must start
 * with a space (a context line) so the grader can select it; the leading space is not shown.
 */
export const transcript = (...lines) => lines.map((line) => ` ${line}`).join('\n');

/** Categories for reviewing a spoken answer line by line (reviewEx). */
export const ANSWER_CATEGORIES = [
  { id: 'we-not-i', label: '"We" hides what the candidate did' },
  { id: 'no-evidence', label: 'Claim with no evidence or number' },
  { id: 'blame', label: 'Blames or disparages someone' },
  { id: 'hypothetical', label: 'Says what they would do, not what they did' },
  { id: 'cut', label: 'Setup or detail the answer does not need' },
  { id: 'ok-nit', label: 'Optional polish' },
];

/** Calibration dimensions with scoring anchors (0-3). Pick the ones an exercise needs with dims(...). */
export const DIMS = {
  structure: { id: 'structure', label: 'Structure', anchors: [
    'No recognisable situation, action and result',
    'The parts are there but out of order or buried in setup',
    'Clear situation, actions and result, with some padding',
    'Short setup, most of the time on actions, a clean result',
  ] },
  ownership: { id: 'ownership', label: 'Ownership', anchors: [
    'Only "we" or "the team"; their own part is unknowable',
    'Their part is mentioned but vague',
    'Clear personal actions and decisions',
    'Personal decisions with reasons, including what they chose not to do',
  ] },
  impact: { id: 'impact', label: 'Impact', anchors: [
    'No result stated',
    'A vague result ("it went well", "people liked it")',
    'A concrete result, partly measured',
    'A measured result tied to what users or the business needed',
  ] },
  reflection: { id: 'reflection', label: 'Reflection', anchors: [
    'None, or a disguised boast',
    'A generic lesson ("communication matters")',
    'A specific lesson that follows from this story',
    'A specific lesson plus evidence it changed what they did later',
  ] },
  depth: { id: 'depth', label: 'Technical depth', anchors: [
    'Cannot say how the system works',
    'Names components but not why they are there',
    'Explains the design and at least one trade-off',
    'Explains trade-offs, rejected alternatives and the limits of the design',
  ] },
  tradeoffs: { id: 'tradeoffs', label: 'Trade-offs', anchors: [
    'Defends the choice as obviously right, or drops it at once',
    'Names one benefit, no cost',
    'States the constraint and the cost that was accepted',
    'Constraint, cost, mitigation, and what would change the decision',
  ] },
  candor: { id: 'candor', label: 'Candor', anchors: [
    'Evasive, or inflates their role',
    'Honest but vague',
    'Honest and specific about their part and limits',
    'Specific, owns the uncomfortable part, and separates fact from guess',
  ] },
  scope: { id: 'scope', label: 'Scope', anchors: [
    'A task they were handed and did as told',
    'A feature they owned inside someone else\'s plan',
    'A team-level problem they shaped while it was still unclear',
    'Work across teams where they set the direction others followed',
  ] },
  influence: { id: 'influence', label: 'Influence', anchors: [
    'Got their way by authority or escalation alone, or did not try',
    'Persuaded by repeating their view',
    'Used evidence and the other side\'s goals to persuade',
    'Built agreement across groups and made adoption easy, with a measured outcome',
  ] },
};
export const dims = (...ids) => ids.map((id) => {
  if (!DIMS[id]) throw new Error(`unknown calibration dimension ${id}`);
  return DIMS[id];
});
