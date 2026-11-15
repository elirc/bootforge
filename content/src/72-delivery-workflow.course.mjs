import readingTheTicket from './72-delivery-workflow/reading-the-ticket.mjs';
import slicingEstimating from './72-delivery-workflow/slicing-estimating.mjs';
import existingCode from './72-delivery-workflow/existing-code.mjs';
import thePr from './72-delivery-workflow/the-pr.mjs';
import reviewAndAfter from './72-delivery-workflow/review-and-after.mjs';
import practiceLab from './72-delivery-workflow/practice-lab.mjs';

export default {
  id: 'delivery-workflow',
  order: 72,
  track: 'tooling',
  title: 'Ticket to Merged PR: Delivering in an Existing Codebase',
  description:
    'The whole path of one ticket on a team: decoding a vague request, writing acceptance criteria and finding the edge cases nobody specified, slicing and estimating, adding a feature inside legacy modules without breaking existing callers, scoping and describing the pull request, responding to review, and verifying the change after it ships. Practices are presented as common conventions with their trade-offs; the legacy modules are plain JavaScript you edit and run.',
  modules: [readingTheTicket, slicingEstimating, existingCode, thePr, reviewAndAfter, practiceLab],
};
