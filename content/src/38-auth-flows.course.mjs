import passwordStorage from './38-auth-flows/password-storage.mjs';
import sessionsCookies from './38-auth-flows/sessions-cookies.mjs';
import accountTokens from './38-auth-flows/account-tokens.mjs';
import oauthOidc from './38-auth-flows/oauth-oidc.mjs';
import mfaTotp from './38-auth-flows/mfa-totp.mjs';
import practiceLab from './38-auth-flows/practice-lab.mjs';

export default {
  id: 'auth-flows',
  order: 38,
  strict: true,
  track: 'backend',
  title: 'Authentication Flows',
  description:
    'Build the flows behind a real login system: scrypt password storage with upgrades, cookies and server sessions, login/logout and remember-me tokens, password reset and email verification, the OAuth 2.0 authorization-code flow with PKCE and OpenID Connect ID tokens, and multi-factor authentication with a TOTP you implement yourself. Crypto runs for real with node:crypto; browsers, email providers and OAuth servers are deterministic plain-JS simulations.',
  modules: [passwordStorage, sessionsCookies, accountTokens, oauthOidc, mfaTotp, practiceLab],
};
