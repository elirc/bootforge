import { quiz, code } from '../_lib.mjs';
import { ref, testAuthoring } from './_shared.mjs';

export const scenarios = `
### More contracts to protect

Four more suites follow, each in a new domain with its own failure modes: search ranking (case, tie-breaks, empty queries), billing proration (rounding direction), login rate limiting (window boundaries, per-key isolation, counting denied attempts), and upload storage keys (path traversal and normalization). For each one, list the plausible bugs first, then choose one input per bug that the correct contract and the bug disagree on.
`;

export const warmup = quiz({
  slug: 'quiz-separating-input',
  title: 'Which input separates the bug?',
  prompt: 'Contract: roundCents(x) rounds half up to an integer. A suspected bug uses Math.floor instead. Which single assertion fails for the buggy version but passes for the correct one?',
  options: [
    'assert.equal(roundCents(4.0001), 4)',
    'assert.equal(roundCents(4.2), 4)',
    'assert.equal(roundCents(4.5), 5)',
    'assert.equal(typeof roundCents(4.5), "number")',
  ],
  answer: 2,
  skills: ['testing'],
  hints: ['Find an input where floor and round-half-up give different answers.'],
  explanation: 'Integers and values below the half point produce the same result under floor and round, so those assertions accept the bug. At 4.5, round-half-up gives 5 and floor gives 4. Choosing inputs where the contract and a plausible bug disagree is the core skill of these exercises.',
});

export const exercises = [
  testAuthoring({
    slug: 'test-search-ranking', title: 'Write the search ranking tests', skills: ['testing', 'data-transformation'], reviewOf: ref('testing', 'test-pagination'),
    prompt: 'Candidate signature: rank(docs, query). Each doc is { id (number), title (string) }. Let q = query trimmed and lowercased. If q is empty return []. A doc matches when its lowercased title contains q. Order matches by tier: exact title match (lowercased title === q) first, then titles that start with q, then other matches; within a tier order by id ascending. Return the matching ids. Never mutate docs. Write tests that catch case-sensitive matching, missing tie-breaks, ignored prefix tiers, untrimmed queries, and empty queries that return everything.',
    solution: code`
      import assert from 'node:assert/strict';
      export function verify(rank) {
        const docs = [
          { id: 5, title: 'Billing FAQ' },
          { id: 2, title: 'billing' },
          { id: 9, title: 'Refunds and billing' },
          { id: 1, title: 'Billing address' },
          { id: 7, title: 'Shipping' },
          { id: 3, title: 'Rebilling rules' },
        ];
        const before = structuredClone(docs);
        assert.deepStrictEqual(rank(docs, 'Billing'), [2, 1, 5, 3, 9]);
        assert.deepStrictEqual(rank(docs, '  billing '), [2, 1, 5, 3, 9]);
        assert.deepStrictEqual(rank(docs, 'ship'), [7]);
        assert.deepStrictEqual(rank(docs, 'nothing'), []);
        assert.deepStrictEqual(rank(docs, '   '), []);
        assert.deepStrictEqual(rank([], 'billing'), []);
        assert.deepStrictEqual(docs, before);
      }
    `,
    candidates: [
      ['accepts a tiered sort implementation', "(docs,query)=>{const q=query.trim().toLowerCase();if(!q)return[];const tier=t=>t===q?0:t.startsWith(q)?1:2;return docs.filter(d=>d.title.toLowerCase().includes(q)).map(d=>({id:d.id,t:tier(d.title.toLowerCase())})).sort((a,b)=>a.t-b.t||a.id-b.id).map(x=>x.id);}", true],
      ['accepts a bucket implementation', "(docs,query)=>{const q=query.trim().toLowerCase();const b=[[],[],[]];if(q)for(const d of docs){const t=d.title.toLowerCase();if(t===q)b[0].push(d.id);else if(t.startsWith(q))b[1].push(d.id);else if(t.includes(q))b[2].push(d.id);}return b.flatMap(x=>[...x].sort((m,n)=>m-n));}", true],
      ['detects case-sensitive matching', "(docs,query)=>{const q=query.trim();if(!q)return[];const tier=t=>t===q?0:t.startsWith(q)?1:2;return docs.filter(d=>d.title.includes(q)).sort((a,b)=>tier(a.title)-tier(b.title)||a.id-b.id).map(d=>d.id);}", false],
      ['detects a missing id tie-break', "(docs,query)=>{const q=query.trim().toLowerCase();if(!q)return[];const tier=t=>t===q?0:t.startsWith(q)?1:2;return docs.filter(d=>d.title.toLowerCase().includes(q)).sort((a,b)=>tier(a.title.toLowerCase())-tier(b.title.toLowerCase())).map(d=>d.id);}", false],
      ['detects an ignored prefix tier', "(docs,query)=>{const q=query.trim().toLowerCase();if(!q)return[];const tier=t=>t===q?0:1;return docs.filter(d=>d.title.toLowerCase().includes(q)).sort((a,b)=>tier(a.title.toLowerCase())-tier(b.title.toLowerCase())||a.id-b.id).map(d=>d.id);}", false],
      ['detects empty queries returning everything', "(docs,query)=>{const q=query.trim().toLowerCase();const tier=t=>t===q?0:t.startsWith(q)?1:2;return docs.filter(d=>d.title.toLowerCase().includes(q)).sort((a,b)=>tier(a.title.toLowerCase())-tier(b.title.toLowerCase())||a.id-b.id).map(d=>d.id);}", false],
      ['detects an untrimmed query', "(docs,query)=>{const q=query.toLowerCase();if(!q.trim())return[];const tier=t=>t===q?0:t.startsWith(q)?1:2;return docs.filter(d=>d.title.toLowerCase().includes(q)).sort((a,b)=>tier(a.title.toLowerCase())-tier(b.title.toLowerCase())||a.id-b.id).map(d=>d.id);}", false],
    ],
    hints: ['Put the docs in an order that differs from id order, so a missing tie-break is visible.', 'Use a mixed-case query and a padded query; include docs in all three tiers.'],
    explanation: 'A fixture whose input order disagrees with id order is what exposes a missing tie-break; a sorted fixture would hide it. Every tier needs at least two members for the within-tier order to matter. The empty and padded queries protect normalization rules that users hit constantly but happy-path tests skip.',
  }),
  testAuthoring({
    slug: 'test-proration', title: 'Write the billing proration tests', skills: ['testing', 'data-integrity'], reviewOf: ref('testing', 'test-pagination'),
    prompt: 'Candidate signature: prorate(priceCents, daysUsed, daysInPeriod). Inputs are trusted integers with priceCents >= 0, daysInPeriod >= 1, and 0 <= daysUsed <= daysInPeriod. Return the charge for the used days in integer cents, rounding half up: Math.round(priceCents * daysUsed / daysInPeriod). Write tests that catch rounding down, rounding up, returning fractional cents, charging for the UNUSED days, and rounding the daily rate before multiplying.',
    solution: code`
      import assert from 'node:assert/strict';
      export function verify(prorate) {
        assert.equal(prorate(3000, 10, 30), 1000);
        assert.equal(prorate(1000, 1, 3), 333);
        assert.equal(prorate(1000, 2, 3), 667);
        assert.equal(prorate(5, 1, 2), 3);
        assert.equal(prorate(999, 0, 30), 0);
        assert.equal(prorate(999, 30, 30), 999);
        assert.equal(prorate(1000, 1, 8), 125);
      }
    `,
    candidates: [
      ['accepts Math.round', '(p,u,d)=>Math.round(p*u/d)', true],
      ['accepts integer half-up arithmetic', '(p,u,d)=>Math.floor((2*p*u+d)/(2*d))', true],
      ['detects rounding down', '(p,u,d)=>Math.floor(p*u/d)', false],
      ['detects rounding up', '(p,u,d)=>Math.ceil(p*u/d)', false],
      ['detects fractional cents', '(p,u,d)=>p*u/d', false],
      ['detects charging the unused days', '(p,u,d)=>Math.round(p*(d-u)/d)', false],
      ['detects rounding the daily rate first', '(p,u,d)=>Math.round(p/d)*u', false],
    ],
    hints: ['Even splits (3000 over 30 days) agree with almost every bug; find thirds and halves.', 'Check both 0 and all days used, and one case where the daily rate is fractional.'],
    explanation: 'Money bugs hide in rounding, so the strongest examples are values that fall just below, just above, and exactly on a half. Integer-arithmetic and Math.round implementations agree on all of them, which is why the suite tests the result rather than the formula. The unused-days and rate-first defects are separated by ordinary, non-boundary inputs.',
  }),
  testAuthoring({
    slug: 'test-login-limiter', title: 'Write the login rate limiter tests', skills: ['testing', 'closures'], reviewOf: ref('testing', 'test-tenant-list'),
    prompt: 'Candidate signature: createLimiter({ max, windowMs }) returns { hit(key, now) }. now is an injected, nondecreasing millisecond value. An ALLOWED hit at time t counts against key while now - t < windowMs. hit returns true and records the hit when fewer than max counted hits exist for that key; otherwise it returns false and records nothing (denied attempts do not extend a lockout). Keys are independent, and each createLimiter call has its own state. Write tests that catch a shared global counter, allowing max + 1 hits, treating a hit exactly windowMs old as still counted, and recording denied attempts.',
    solution: code`
      import assert from 'node:assert/strict';
      export function verify(createLimiter) {
        const limiter = createLimiter({ max: 2, windowMs: 1000 });
        assert.equal(limiter.hit('a', 0), true);
        assert.equal(limiter.hit('a', 100), true);
        assert.equal(limiter.hit('a', 200), false);
        assert.equal(limiter.hit('b', 200), true);
        assert.equal(limiter.hit('a', 999), false);
        assert.equal(limiter.hit('a', 1000), true);
        assert.equal(limiter.hit('a', 1100), true);
        assert.equal(limiter.hit('a', 1101), false);
        const fresh = createLimiter({ max: 1, windowMs: 50 });
        assert.equal(fresh.hit('a', 1101), true);
        assert.equal(fresh.hit('a', 1150), false);
        assert.equal(fresh.hit('a', 1151), true);
      }
    `,
    candidates: [
      ['accepts a filtered log per key', '({max,windowMs})=>{const log=new Map();return{hit(key,now){const xs=(log.get(key)||[]).filter(t=>now-t<windowMs);if(xs.length>=max){log.set(key,xs);return false;}xs.push(now);log.set(key,xs);return true;}};}', true],
      ['accepts a queue that evicts old hits', '({max,windowMs})=>{const q=new Map();return{hit(key,now){if(!q.has(key))q.set(key,[]);const a=q.get(key);while(a.length&&now-a[0]>=windowMs)a.shift();if(a.length<max){a.push(now);return true;}return false;}};}', true],
      ['detects one global counter for all keys', '({max,windowMs})=>{let xs=[];return{hit(key,now){xs=xs.filter(t=>now-t<windowMs);if(xs.length>=max)return false;xs.push(now);return true;}};}', false],
      ['detects allowing max + 1 hits', '({max,windowMs})=>{const log=new Map();return{hit(key,now){const xs=(log.get(key)||[]).filter(t=>now-t<windowMs);log.set(key,xs);if(xs.length>max)return false;xs.push(now);return true;}};}', false],
      ['detects an inclusive window edge', '({max,windowMs})=>{const log=new Map();return{hit(key,now){const xs=(log.get(key)||[]).filter(t=>now-t<=windowMs);log.set(key,xs);if(xs.length>=max)return false;xs.push(now);return true;}};}', false],
      ['detects recording denied attempts', '({max,windowMs})=>{const log=new Map();return{hit(key,now){const xs=(log.get(key)||[]).filter(t=>now-t<windowMs);xs.push(now);log.set(key,xs);return xs.length<=max;}};}', false],
    ],
    hints: ['Drive the clock yourself: hits at 0, 100, 200 with max 2 reveal the off-by-one.', 'Test a hit exactly windowMs after the first one, and interleave a second key.', 'After a denied attempt, check when the key is allowed again.'],
    explanation: 'An injected clock turns time-based behaviour into ordinary inputs, so each boundary can be hit exactly. The second key catches shared state, the hit at exactly windowMs separates exclusive from inclusive windows, and the recovery check after denied attempts catches lockouts that extend themselves. The two correct candidates store hits differently, so the suite has to test outcomes.',
  }),
  testAuthoring({
    slug: 'test-storage-key', title: 'Write the upload storage-key tests', skills: ['testing', 'injection-defense'], reviewOf: ref('testing', 'test-search-ranking'),
    prompt: 'Candidate signature: storageKey(orgId, filename) returns orgId + "/" + safe, where safe is computed from filename by: (1) lowercasing; (2) replacing each run of characters outside a-z, 0-9 and "." with a single "-"; (3) replacing each run of two or more "." with a single "."; (4) removing leading and trailing "." and "-" characters; (5) using "file" if nothing is left. orgId is trusted. Write tests that catch: no dot collapsing (so ".." survives), no lowercasing, a leading dot surviving, a missing org prefix, and a missing "file" fallback.',
    solution: code`
      import assert from 'node:assert/strict';
      export function verify(storageKey) {
        assert.equal(storageKey('org1', 'Report.PDF'), 'org1/report.pdf');
        assert.equal(storageKey('org1', 'a..b.txt'), 'org1/a.b.txt');
        assert.equal(storageKey('org1', '.env'), 'org1/env');
        assert.equal(storageKey('org1', '../../secret'), 'org1/secret');
        assert.equal(storageKey('org1', 'Q3 report (final).pdf'), 'org1/q3-report-final-.pdf');
        assert.equal(storageKey('org1', '???'), 'org1/file');
        assert.equal(storageKey('org2', 'x'), 'org2/x');
      }
    `,
    candidates: [
      ['accepts a regex pipeline', "(orgId,name)=>{const s=name.toLowerCase().replace(/[^a-z0-9.]+/g,'-').replace(/[.]{2,}/g,'.').replace(/^[.-]+|[.-]+$/g,'');return orgId+'/'+(s||'file');}", true],
      ['accepts a character loop', "(orgId,name)=>{let out='';for(const ch of name.toLowerCase()){const ok=(ch>='a'&&ch<='z')||(ch>='0'&&ch<='9')||ch==='.';const c=ok?ch:'-';if(c==='-'&&out.endsWith('-'))continue;if(c==='.'&&out.endsWith('.'))continue;out+=c;}while(out.startsWith('.')||out.startsWith('-'))out=out.slice(1);while(out.endsWith('.')||out.endsWith('-'))out=out.slice(0,-1);return orgId+'/'+(out||'file');}", true],
      ['detects dot runs surviving', "(orgId,name)=>{const s=name.toLowerCase().replace(/[^a-z0-9.]+/g,'-').replace(/^[.-]+|[.-]+$/g,'');return orgId+'/'+(s||'file');}", false],
      ['detects missing lowercasing', "(orgId,name)=>{const s=name.replace(/[^a-zA-Z0-9.]+/g,'-').replace(/[.]{2,}/g,'.').replace(/^[.-]+|[.-]+$/g,'');return orgId+'/'+(s||'file');}", false],
      ['detects a leading dot surviving', "(orgId,name)=>{const s=name.toLowerCase().replace(/[^a-z0-9.]+/g,'-').replace(/[.]{2,}/g,'.').replace(/^-+|-+$/g,'');return orgId+'/'+(s||'file');}", false],
      ['detects a missing org prefix', "(orgId,name)=>{const s=name.toLowerCase().replace(/[^a-z0-9.]+/g,'-').replace(/[.]{2,}/g,'.').replace(/^[.-]+|[.-]+$/g,'');return s||'file';}", false],
      ['detects a missing fallback', "(orgId,name)=>{const s=name.toLowerCase().replace(/[^a-z0-9.]+/g,'-').replace(/[.]{2,}/g,'.').replace(/^[.-]+|[.-]+$/g,'');return orgId+'/'+s;}", false],
    ],
    hints: ['Write one filename per rule in the contract, plus one per listed bug.', 'A traversal string such as "../../secret" is stripped by the leading-character rule; you also need ".." in the MIDDLE of a name.'],
    explanation: 'Normalization contracts have several independent steps, and each step needs an input that only it changes. The interesting case is that "../../secret" is already neutralized by stripping leading characters, so a bug that keeps internal ".." needs a different example. Protecting the org prefix matters as much as the filename rules, because it is the tenant boundary in object storage.',
  }),
];
