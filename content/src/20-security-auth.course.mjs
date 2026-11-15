import inputValidation from './20-security-auth/input-validation.mjs';
import hashingCrypto from './20-security-auth/hashing-crypto.mjs';
import tokensSessions from './20-security-auth/tokens-sessions.mjs';
import authorization from './20-security-auth/authorization.mjs';
import classicVulns from './20-security-auth/classic-vulns.mjs';
import practiceLab from './20-security-auth/practice-lab.mjs';
import browserSecurity from './20-security-auth/browser-security.mjs';

export default {
  id: 'security-auth',
  order: 20,
  strict: true,
  title: 'Web Security & Auth Fundamentals',
  description:
    'Defensive security for web developers: validate and escape untrusted input, hash and sign with node:crypto, build and verify tokens and sessions, enforce authorization, and shut down the classics — injection, XSS, CSRF, open redirects, and brute force.',
  modules: [inputValidation, hashingCrypto, tokensSessions, authorization, classicVulns, browserSecurity, practiceLab],
};
