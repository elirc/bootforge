import billing from './62-design-mock-loops/billing.mjs';
import metering from './62-design-mock-loops/metering.mjs';
import flagService from './62-design-mock-loops/flag-service.mjs';
import bulkIo from './62-design-mock-loops/bulk-io.mjs';
import auditPlatform from './62-design-mock-loops/audit-platform.mjs';
import approvals from './62-design-mock-loops/approvals.mjs';
import practiceLab from './62-design-mock-loops/practice-lab.mjs';

export default {
  id: 'design-mock-loops',
  order: 62,
  strict: true,
  track: 'architecture',
  title: 'Full Mock Loops: SaaS Platform Cases',
  description:
    'Six full mock design rounds on SaaS-shaped prompts, which are common at product companies: subscription billing, usage metering and quotas, a feature-flag service, bulk CSV import, an audit and compliance event platform, and an approval-workflow engine. Each case asks for the 45-minute answer once, walks a model answer step by step, codes the core mechanism as a deterministic simulation, and then runs a deep dive and follow-up gauntlet with mid/senior rubrics. Prerequisites: courses 29-32 and 54 (finish System Design Interview Practice first); the rest of the Architecture interviews track helps but is not required. Billing overlaps the subscriptions project in course 16, which this course builds on rather than repeats. Providers, brokers, CDNs and clusters are plain-JS simulations that leave out networking and real failure timing; the import and audit-store challenges run real in-memory SQLite.',
  modules: [billing, metering, flagService, bulkIo, auditPlatform, approvals, practiceLab],
};
