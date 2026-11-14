import threatModeling from './59-security-architecture/threat-modeling.mjs';
import authorization from './59-security-architecture/authorization.mjs';
import keysSecrets from './59-security-architecture/keys-secrets.mjs';
import abuseEdge from './59-security-architecture/abuse-edge.mjs';
import governance from './59-security-architecture/governance.mjs';
import practiceLab from './59-security-architecture/practice-lab.mjs';
import { applyCore } from './59-security-architecture/core.mjs';

// Wave 15 (c17b): applyCore adds the multi-tenancy lesson (authorization/tenant-isolation), the new design items,
// explain-backs, retrievals of auth-flows ideas, senior upgrade items and mutation-test cases.

export default applyCore({
  id: 'security-architecture',
  order: 59,
  track: 'architecture',
  title: 'Security Architecture for Design Interviews',
  description:
    'Prerequisites: courses 29-32 (system design) and 54 (System Design Interview Practice); Web Security & Auth (38) covers the underlying mechanisms. Security at the architecture level, the way design interviewers probe it: threat-model a design in five minutes with trust boundaries and STRIDE-lite, choose between attribute and relationship-based authorization, decide where checks run and how fast revocation takes effect, and keep tenants isolated beyond the repository (tenant-aware indexes, caches, search, exports and row-level security as a second layer), rotate secrets without downtime, use envelope encryption, blind indexes, tokenization, and log redaction for PII, defend login and product features against credential stuffing and server-side request forgery, and answer operator-access and compliance-scope follow-ups. Practice is diagrams to critique or draw, design reviews of real diffs, a debugging session, written mock answers with Mid bar and Senior bar rubrics and senior "upgrade this answer" items, plus code drills. Code drills are deterministic analyzers and simulations over JSON diagrams, policies, key schedules, and event logs; caches, replicas, DNS, fetchers, and KMS outages are simulated with injected functions and nothing touches a real network. AES-256-GCM and HMAC come from node:crypto with fixed test keys and IVs (a test-only device). Compliance content is a simplified model for reasoning, not legal advice.',
  modules: [threatModeling, authorization, keysSecrets, abuseEdge, governance, practiceLab],
});
