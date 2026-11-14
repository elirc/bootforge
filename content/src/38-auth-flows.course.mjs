import untrustedInput from './38-auth-flows/untrusted-input.mjs';
import passwordStorage from './38-auth-flows/password-storage.mjs';
import sessionsCookies from './38-auth-flows/sessions-cookies.mjs';
import accountTokens from './38-auth-flows/account-tokens.mjs';
import authorization from './38-auth-flows/authorization.mjs';
import webAttacks from './38-auth-flows/web-attacks.mjs';
import oauthOidc from './38-auth-flows/oauth-oidc.mjs';
import mfaTotp from './38-auth-flows/mfa-totp.mjs';
import practiceLab from './38-auth-flows/practice-lab.mjs';
import { applyReinforcement } from './38-auth-flows/reinforce.mjs';

// Wave 15 (B-07): security-auth (20) merged in here and archived. Module ids of the original auth-flows modules
// are unchanged, so learner progress carries over; the merged modules are new.
// Round 2 (c08): web-attacks moved to the end, so its lessons can retrieve the OAuth, MFA and passkey ideas
// (module order does not change any exercise id).
export default applyReinforcement({
  id: 'auth-flows',
  order: 38,
  track: 'backend',
  title: 'Web Security & Auth',
  description:
    'Defend a CRUD web app end to end: validate untrusted input (mass assignment, prototype pollution), render user rich text by escaping first with CSP as the second layer, store passwords with scrypt, run cookie sessions and login/logout, issue remember-me, reset and verification tokens, enforce authorization and stop IDOR, add OAuth 2.0 with PKCE and OpenID Connect, TOTP and passkeys, then shut down SQL injection (identifiers and second-order), CSRF, CORS mistakes, open redirects, brute force and SSRF. Crypto and SQL run for real (node:crypto, node:sqlite); browsers, email providers and OAuth servers are deterministic plain-JS simulations.',
  modules: [untrustedInput, passwordStorage, sessionsCookies, accountTokens, authorization, oauthOidc, mfaTotp, webAttacks, practiceLab],
});
