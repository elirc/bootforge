import scorecard from './55-design-leveling/scorecard.mjs';
import driving from './55-design-leveling/driving.mjs';
import projectDeepDive from './55-design-leveling/project-deep-dive.mjs';
import techLeadership from './55-design-leveling/tech-leadership.mjs';
import calibration from './55-design-leveling/calibration.mjs';
import practiceLab from './55-design-leveling/practice-lab.mjs';

export default {
  id: 'design-leveling',
  order: 55,
  strict: true,
  track: 'architecture',
  title: 'Design Interview Leveling: Mid vs Senior',
  description:
    'Finish System Design Interview Practice (54) first. This course teaches how design rounds are commonly scored and what separates a solid mid-level answer from a senior one: how interviewers record evidence per dimension, the patterns that get candidates down-leveled, how to drive scope and absorb pushback, how to survive the past-project deep dive, how to present alternatives and answer technical-leadership questions, and how to calibrate by grading and upgrading transcripts. Prerequisites: courses 29 to 32 and 54. The scoring models here are toy models of a common rubric shape (real companies differ), the code drills are small deterministic scorers, linters, and planners that detect missing evidence rather than judge correctness, and most practice is written answers you self-assess against split Mid bar / Senior bar rubrics, which is self-assessment, not proof of a level.',
  modules: [scorecard, driving, projectDeepDive, techLeadership, calibration, practiceLab],
};
