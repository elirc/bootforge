import framework from './54-system-design-interview/framework.mjs';
import estimation from './54-system-design-interview/estimation.mjs';
import apiDataModel from './54-system-design-interview/api-data-model.mjs';
import tradeoffs from './54-system-design-interview/tradeoffs.mjs';
import freshPrompts from './54-system-design-interview/fresh-prompts.mjs';
import practiceLab from './54-system-design-interview/practice-lab.mjs';

export default {
  id: 'system-design-interview',
  order: 54,
  strict: true,
  track: 'system-design',
  title: 'System Design Interview Practice',
  description:
    'Practice the system design interview itself: run the 45-minute framework and keep time, ask clarifying questions that shape the design, do estimation drills with exact numbers, sketch APIs and data models as data you can validate, articulate trade-offs, and answer fresh prompts (ride matching, a flash-sale ticket drop, a web crawler, a metrics system, notification fan-out, and live document presence). Worked examples walk complete answers and written mock answers come with rubrics. Code drills are deterministic plain-JS calculators, planners, validators, and simulations of each design\'s key mechanism; nothing talks to a real network or cluster.',
  modules: [framework, estimation, apiDataModel, tradeoffs, freshPrompts, practiceLab],
};
