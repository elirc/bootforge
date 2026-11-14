// Course 55: "The design interview: method and scoring" (wave 15, c17a). Modules 1–4 came from System Design
// Interview Practice (54, archived; its fresh prompts moved to the case library, course 62); modules 5–9 are the
// original Design Interview Leveling course, whose ids are unchanged.
import framework from './55-design-leveling/framework.mjs';
import estimation from './55-design-leveling/estimation.mjs';
import apiDataModel from './55-design-leveling/api-data-model.mjs';
import tradeoffs from './55-design-leveling/tradeoffs.mjs';
import scorecard from './55-design-leveling/scorecard.mjs';
import driving from './55-design-leveling/driving.mjs';
import projectDeepDive from './55-design-leveling/project-deep-dive.mjs';
import techLeadership from './55-design-leveling/tech-leadership.mjs';
import calibration from './55-design-leveling/calibration.mjs';
import practiceLab from './55-design-leveling/practice-lab.mjs';
import { wave15 } from './55-design-leveling/wave15.mjs';

export default {
  id: 'design-leveling',
  order: 55,
  track: 'system-design',
  title: 'The Design Interview: Method and Scoring',
  description:
    'Prerequisites: courses 29 and 31 (system design fundamentals and CRUD system design). How to run a 45-minute design round and how it is scored. The method: phases with time budgets, clarifying questions that change the design, estimates that decide something, the API and data model before the boxes, trade-offs stated as evidence, and a deep dive at the real risk. The scoring: how interviewers record evidence per dimension, the habits that get answers down-levelled, driving scope and answering pushback, telling and defending a past-project story (including one built from your own `bf log`), presenting alternatives and leading migrations, and grading and upgrading transcripts until you can see the mid-to-senior delta yourself. Practice is estimates, debugging-style sessions of a round, a design review, worked examples, and written answers you self-assess against Mid bar / Senior bar rubrics; the scoring models are toy models of a common rubric shape, and real companies differ. Then practise whole rounds on the Mock interview page (/mock).',
  modules: [framework, estimation, apiDataModel, tradeoffs, scorecard, driving, projectDeepDive, techLeadership, calibration, practiceLab].map(wave15),
};
