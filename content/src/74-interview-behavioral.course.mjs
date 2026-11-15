import scoring from './74-interview-behavioral/scoring.mjs';
import storyBank from './74-interview-behavioral/story-bank.mjs';
import twoMinuteStory from './74-interview-behavioral/two-minute-story.mjs';
import projectDeepDive from './74-interview-behavioral/project-deep-dive.mjs';
import followUps from './74-interview-behavioral/follow-ups.mjs';
import leveling from './74-interview-behavioral/leveling.mjs';
import practiceLab from './74-interview-behavioral/practice-lab.mjs';

export default {
  id: 'interview-behavioral',
  order: 74,
  track: 'interview',
  title: 'Behavioral & Project Deep-Dive Interviews',
  description:
    'Behavioral and project deep-dive rounds for mid and senior CRUD web engineers: how answers are turned into notes and scores, building a story bank that covers ownership, conflict, failure, ambiguity, influence and growing others, telling a story in two minutes with "I" and real numbers, touring a system you shipped and answering "why not X?", surviving follow-ups and pushback, and the signals that separate a mid-level answer from a senior one. Be clear about what is measured: your own story drafts are self-assessed against Mid bar / Senior bar rubrics, which is practice and not proof of a level. The graded skill is calibration (scoring sample answers within one point of a reference), together with scripted follow-up interviews, transcript reviews and typed recall. The scorecards and interviewers are models of a common pattern; real companies differ.',
  modules: [scoring, storyBank, twoMinuteStory, projectDeepDive, followUps, leveling, practiceLab],
};
