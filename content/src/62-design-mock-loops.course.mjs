import billing from './62-design-mock-loops/billing.mjs';
import metering from './62-design-mock-loops/metering.mjs';
import flagService from './62-design-mock-loops/flag-service.mjs';
import bulkIo from './62-design-mock-loops/bulk-io.mjs';
import auditPlatform from './62-design-mock-loops/audit-platform.mjs';
import approvals from './62-design-mock-loops/approvals.mjs';
import commerceCases from './62-design-mock-loops/commerce-cases.mjs';
import platformCases from './62-design-mock-loops/platform-cases.mjs';
import freshPrompts from './62-design-mock-loops/fresh-prompts.mjs';
import practiceLab from './62-design-mock-loops/practice-lab.mjs';

export default {
  id: 'design-mock-loops',
  order: 62,
  track: 'architecture',
  title: 'Case Library: 15 Design Interview Cases',
  description:
    'One practice loop, learned once and repeated on 15 cases that favour CRUD and SaaS products: subscription billing, usage metering, a feature-flag service, bulk import and export, an audit platform, approval workflows, an online store, hotel bookings, a wallet ledger, a multi-tenant tracker, a public API with webhooks, a URL shortener, a ticket drop, notification fan-out and live presence. Every case follows the same 45-minute template: the prompt, clarifying questions whose answers appear only when you ask, an estimate, a diagram you draw, the API and data model, one deep dive coded as a tested drill (real in-memory SQLite where it matters), three follow-ups in the course 61 structures, and a mock answer you write before the model answer, the hidden requirements and the mid/senior deltas are shown. The first six cases also run timed in the mock interview (/mock). Prerequisites: courses 29 and 31 (system design fundamentals and CRUD system design); the design-interview method course and course 61 help but are not required. Providers, brokers, CDNs and clusters are plain-JS simulations that leave out networking and real failure timing.',
  modules: [billing, metering, flagService, bulkIo, auditPlatform, approvals, commerceCases, platformCases, freshPrompts, practiceLab],
};
