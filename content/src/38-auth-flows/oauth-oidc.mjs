import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, CLOCK, sha256b64url, hmacB64url, explainBack } from './_auth.mjs';

const M = 'oauth-oidc';

// ---------- build-time helpers ----------
function authUrlRef(cfg, state) {
  const u = new URL(cfg.authorizeEndpoint);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('client_id', cfg.clientId);
  u.searchParams.set('redirect_uri', cfg.redirectUri);
  u.searchParams.set('scope', cfg.scopes.join(' '));
  u.searchParams.set('state', state);
  return u.href;
}
const CFG = { authorizeEndpoint: 'https://id.example.com/authorize', tokenEndpoint: 'https://id.example.com/token', clientId: 'app-123', clientSecret: 's3cr3t', redirectUri: 'https://app.test/callback', scopes: ['openid', 'email'] };
const CFG2 = { ...CFG, authorizeEndpoint: 'https://login.example.org/oauth2/authorize?tenant=acme', clientId: 'web client', redirectUri: 'https://app.test/auth/cb?from=login', scopes: ['read:repos'] };

const jwt = (header, payload, secret) => {
  const h = Buffer.from(JSON.stringify(header)).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${h}.${p}.${hmacB64url(secret, `${h}.${p}`)}`;
};
const ISS = 'https://id.example.com';
const KEY = 'shared-hs256-key';
const CLAIMS = { iss: ISS, sub: 'user-42', aud: 'app-123', exp: 2000, iat: 1000, nonce: 'n-0S6_WzA2Mj', email: 'ana@x.com', email_verified: true };
const ID_OK = jwt({ alg: 'HS256', typ: 'JWT' }, CLAIMS, KEY);
const ID_NONE = (() => {
  const h = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
  const p = Buffer.from(JSON.stringify(CLAIMS)).toString('base64url');
  return `${h}.${p}.`;
})();
const ID_OTHER_AUD = jwt({ alg: 'HS256' }, { ...CLAIMS, aud: 'someone-else' }, KEY);
const ID_WRONG_KEY = jwt({ alg: 'HS256' }, CLAIMS, 'attacker-key');
const ID_TAMPERED = (() => { const [h, , s] = ID_OK.split('.'); return `${h}.${Buffer.from(JSON.stringify({ ...CLAIMS, sub: 'admin' })).toString('base64url')}.${s}`; })();
const EVENT = 'http://schemas.openid.net/event/backchannel-logout';
const LOGOUT_OK = jwt({ alg: 'HS256', typ: 'logout+jwt' }, { iss: ISS, aud: 'app-123', iat: 1500, jti: 'j1', sid: 'sess-9', events: { [EVENT]: {} } }, KEY);
const LOGOUT_SUB = jwt({ alg: 'HS256' }, { iss: ISS, aud: ['app-123'], iat: 1500, jti: 'j2', sub: 'user-42', events: { [EVENT]: {} } }, KEY);
const LOGOUT_NONCE = jwt({ alg: 'HS256' }, { iss: ISS, aud: 'app-123', iat: 1500, sid: 'x', nonce: 'n', events: { [EVENT]: {} } }, KEY);
const LOGOUT_NOEVENT = jwt({ alg: 'HS256' }, { iss: ISS, aud: 'app-123', iat: 1500, sid: 'x', events: {} }, KEY);
const LOGOUT_NOSUBJ = jwt({ alg: 'HS256' }, { iss: ISS, aud: 'app-123', iat: 1500, events: { [EVENT]: {} } }, KEY);
const LOGOUT_ID = ID_OK; // an ID token is not a logout token
// Survivor-killing fixtures (wave 15): two rules broken at once, so the check order is observable.
const LOGOUT_NONCE_NOSUBJ = jwt({ alg: 'HS256' }, { iss: ISS, aud: 'app-123', iat: 1500, nonce: 'n', events: { [EVENT]: {} } }, KEY);
const ID_ONE_AUD = jwt({ alg: 'HS256' }, { ...CLAIMS, aud: ['app-123'] }, KEY);

// ---------- Lesson 1: the authorization-code flow ----------

const authorizationCode = lesson('authorization-code', 'The authorization-code flow', `
## Logging in with someone else's account system

"Sign in with Google/GitHub" is **OAuth 2.0** (delegated authorization) plus **OpenID Connect** (identity on top). There are four roles:

- **Resource owner**: the user.
- **Client**: your app.
- **Authorization server**: the provider's login and consent service (\`/authorize\`, \`/token\`).
- **Resource server**: the API that accepts the access token.

## The authorization-code flow, step by step

1. Your app redirects the browser to \`/authorize?response_type=code&client_id=...&redirect_uri=...&scope=...&state=...\`.
2. The user logs in **at the provider** and consents. Your app never sees their password.
3. The provider redirects back to your \`redirect_uri\` with \`?code=...&state=...\`.
4. Your **server** checks \`state\`, then POSTs the code to \`/token\` with its client credentials, server to server (the "back channel").
5. The provider returns an **access token** (and with OIDC, an **ID token**).

Why the two hops? The browser-visible redirect only carries a short-lived, single-use **code**, which is useless without the client secret. Tokens travel over the back channel and never sit in browser history.

**\`state\`** is a random value your app stores in the user's session before redirecting and compares on return. Without it, an attacker can complete a flow with *their* code in *your* browser and log you into the attacker's account (login CSRF).

The provider must compare \`redirect_uri\` with the registered value by **exact string match**. Prefix or pattern matching lets attackers steer codes to their own hosts.

In this lesson, the authorization server, the browser redirects, and the token endpoint are **simulated** with plain functions and URL strings; nothing touches the network.

### Worked example: the callback handler

\`\`\`js
function handleCallback(url, session) {
  const params = new URL(url).searchParams;
  if (!session.oauthState || params.get('state') !== session.oauthState) return { error: 'state-mismatch' };
  delete session.oauthState;
  if (params.get('error')) return { error: params.get('error') };
  return { code: params.get('code') };
}
\`\`\`

Parse the query with \`URL\`. Compare \`state\` against the value saved before the redirect, and fail if either side is missing. Delete the saved state so it cannot be replayed. Only then look at \`error\` or \`code\`.

### Common mistakes

- Skipping or reusing \`state\`.
- Sending the client secret from browser code. Secrets belong on the server; public clients use PKCE (next lesson).
- Registering wildcard redirect URIs, or matching them with \`startsWith\`.
- Treating an access token as proof of who the user is. That is what the OIDC ID token is for.
`, [
  quiz({
    slug: 'quiz-back-channel',
    prompt: 'Why does the provider redirect back with a short-lived code instead of the access token itself?',
    options: [
      'The code can leak via the browser but is useless alone; tokens go server to server',
      'Codes are shorter than tokens, so the redirect URL stays under the browser length limit',
      'Browsers cannot store access tokens, so the app has to fetch a fresh one on every page',
      'The code is encrypted by the provider while tokens are not'
    ],
    answer: 0,
    hints: ['Think about where browser URLs end up: history, logs, Referer headers.'],
    skills: ['authentication'],
    explanation: 'URLs leak through history, proxies, and Referer headers. A code that expires in a minute, works once, and needs the client\'s credentials to redeem makes such a leak mostly harmless, while the real tokens never touch the browser.',
  }),
  flashcard({
    slug: 'card-oauth-state',
    front: 'What attack does the OAuth `state` parameter prevent, and how?',
    back: 'Login CSRF: an attacker finishing a flow with their own code in your browser. The app stores a random `state` before redirecting and rejects callbacks whose `state` does not match.',
    explanation: 'Without state, the callback cannot tell whether this browser started the flow. With it, an injected callback carries the wrong or no state and is rejected.',
    skills: ['authentication'],
  }),
  stepsEx({
    slug: 'worked-code-flow',
    title: 'Tracing one sign-in',
    prompt: 'Ana clicks "Sign in with ExampleID" on app.test. Predict each hop.',
    tier: 'core',
    steps: [
      { text: 'app.test generates `state = "xyz"`, saves it in Ana\'s session, and redirects her to `https://id.example.com/authorize?response_type=code&client_id=app-123&redirect_uri=https://app.test/callback&scope=openid%20email&state=xyz`.',
        question: 'Where does Ana type her password?', options: ['On id.example.com', 'On app.test, which forwards it', 'Nowhere'], answer: 0 },
      { text: 'She authenticates at the provider, which shows a consent screen for "openid email". She approves. The provider redirects to `https://app.test/callback?code=SplxlO&state=xyz`.',
        question: 'What must app.test check first?', options: ['That state equals the saved "xyz"', 'That the code is at least 32 characters long', 'Nothing: call /token immediately, the provider checks it'], answer: 0 },
      { text: 'State matches, so this browser started the flow. app.test\'s server POSTs `grant_type=authorization_code&code=SplxlO&redirect_uri=https://app.test/callback` to `/token`, authenticating with its client id and secret.',
        question: 'Why does the token request repeat redirect_uri?', options: ['The provider checks it equals the one the code was issued for', 'To tell the provider where to send the tokens back to', 'So the provider can redirect the browser again after the exchange'], answer: 0 },
      { text: 'The provider checks the code (unused, unexpired, issued to this client for this redirect URI) and answers with JSON: an access token, its lifetime, and, because `openid` was requested, an ID token. app.test then creates its **own** session for Ana. Provider tokens are not used as app session cookies.' },
    ],
    hints: ['Each check binds one step to the previous one.'],
    explanation: 'State binds the callback to the browser, the redirect URI binds the code to where it was delivered, and client authentication binds the code to your app. Remove any one and a specific attack opens up.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'build-authorize-url',
    title: 'Build the authorization URL',
    prompt: 'Export `buildAuthorizeUrl(config, state)`. Start from `config.authorizeEndpoint` (keep any existing query) and set, in this order, `response_type=code`, `client_id`, `redirect_uri`, `scope` (the `config.scopes` array joined by spaces), and `state`. Use `URL` and `searchParams.set`, and return `url.href`.',
    fn: 'buildAuthorizeUrl',
    cases: [
      { args: [CFG, 'xyz'], expect: authUrlRef(CFG, 'xyz') },
      { args: [CFG2, 'a/b+c'], expect: authUrlRef(CFG2, 'a/b+c') },
    ],
    starter: S('buildAuthorizeUrl(config, state)'),
    solution: code`
      export function buildAuthorizeUrl(config, state) {
        const url = new URL(config.authorizeEndpoint);
        url.searchParams.set('response_type', 'code');
        url.searchParams.set('client_id', config.clientId);
        url.searchParams.set('redirect_uri', config.redirectUri);
        url.searchParams.set('scope', config.scopes.join(' '));
        url.searchParams.set('state', state);
        return url.href;
      }
    `,
    hints: ['`searchParams.set` handles all the escaping, including the `?` and `=` inside redirect_uri.'],
    explanation: 'Letting `URLSearchParams` encode values avoids the classic bug of a redirect URI with its own query string corrupting the outer URL. The second case keeps the endpoint\'s `tenant` parameter and safely encodes a space, slash, and plus.',
    skills: ['authentication', 'http-semantics'],
  }),
  fnEx({
    slug: 'parse-callback',
    title: 'Parse the callback',
    prompt: "Export `parseCallback(callbackUrl, expectedState)`. Read the query with `URL`. Return, checking in this order: `{ error: 'state-mismatch' }` if `expectedState` is empty or the `state` parameter differs; `{ error: <value> }` if an `error` parameter is present; `{ error: 'missing-code' }` if there is no `code`; otherwise `{ code }`.",
    fn: 'parseCallback',
    cases: [
      { args: ['https://app.test/callback?code=SplxlO&state=xyz', 'xyz'], expect: { code: 'SplxlO' } },
      { args: ['https://app.test/callback?code=SplxlO&state=abc', 'xyz'], expect: { error: 'state-mismatch' } },
      { args: ['https://app.test/callback?code=SplxlO', 'xyz'], expect: { error: 'state-mismatch' } },
      { args: ['https://app.test/callback?code=SplxlO&state=', ''], expect: { error: 'state-mismatch' } },
      { args: ['https://app.test/callback?error=access_denied&state=xyz', 'xyz'], expect: { error: 'access_denied' } },
      { args: ['https://app.test/callback?state=xyz', 'xyz'], expect: { error: 'missing-code' } },
      { args: ['https://app.test/callback?error=access_denied&state=forged', 'xyz'], expect: { error: 'state-mismatch' } },
    ],
    starter: S('parseCallback(callbackUrl, expectedState)'),
    solution: code`
      export function parseCallback(callbackUrl, expectedState) {
        const params = new URL(callbackUrl).searchParams;
        if (!expectedState || params.get('state') !== expectedState) return { error: 'state-mismatch' };
        if (params.has('error')) return { error: params.get('error') };
        const code = params.get('code');
        if (!code) return { error: 'missing-code' };
        return { code };
      }
    `,
    hints: ['An empty expected state must never match an empty incoming state.'],
    explanation: 'The state check comes first so nothing from an unsolicited callback is trusted, not even its error. Refusing an empty expected state closes the hole where a session without a pending flow would match a callback with `state=`.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'build-token-request',
    title: 'Build the token request',
    prompt: "Export `buildTokenRequest(config, code)` returning `{ method: 'POST', url: config.tokenEndpoint, headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + base64(clientId + ':' + clientSecret) }, body }`, where `body` is `new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: config.redirectUri }).toString()`.",
    fn: 'buildTokenRequest',
    cases: [CFG, CFG2].map((c, i) => {
      const codeVal = i ? 'a b&c' : 'SplxlO';
      return { args: [c, codeVal], expect: { method: 'POST', url: c.tokenEndpoint, headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + Buffer.from(`${c.clientId}:${c.clientSecret}`).toString('base64') }, body: new URLSearchParams({ grant_type: 'authorization_code', code: codeVal, redirect_uri: c.redirectUri }).toString() } };
    }),
    starter: S('buildTokenRequest(config, code)'),
    solution: code`
      export function buildTokenRequest(config, code) {
        const credentials = Buffer.from(config.clientId + ':' + config.clientSecret).toString('base64');
        return {
          method: 'POST',
          url: config.tokenEndpoint,
          headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + credentials },
          body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: config.redirectUri }).toString(),
        };
      }
    `,
    hints: ['HTTP Basic is `base64(id + ":" + secret)`, plain base64 (not base64url).'],
    explanation: 'The token endpoint takes a form-encoded body, not JSON, and authenticates the client with HTTP Basic. Building the request as data keeps it testable here; in production the same object goes to `fetch`.',
    skills: ['authentication', 'http-semantics'],
  }),
  parsonsEx({
    slug: 'parsons-callback',
    title: 'Assemble the callback handler',
    prompt: 'Arrange the lines into `handleCallback(url, session)`, which validates state (single use) before trusting anything else.',
    lines: [
      'function handleCallback(url, session) {',
      '  const params = new URL(url).searchParams;',
      '  const expected = session.oauthState;',
      '  delete session.oauthState;',
      "  if (!expected || params.get('state') !== expected) return { error: 'state-mismatch' };",
      "  if (params.has('error')) return { error: params.get('error') };",
      "  return { code: params.get('code') };",
      '}',
    ],
    distractors: ["  if (params.get('state')) return { code: params.get('code') };"],
    groups: [[2, 3]],
    hints: ['Read the saved state, then remove it so it cannot be used twice.'],
    explanation: 'Deleting the saved state right after reading it makes every state single-use, even when the check fails. The distractor accepts any non-empty state, which is the same as having no state at all.',
    skills: ['authentication'],
  }),
  spotEx({
    slug: 'spot-redirect-prefix',
    title: 'Codes sent to the wrong host',
    prompt: 'A bug bounty report: the authorization server issued a code to `https://app.test.evil.net/steal` for client `app-123`, whose registered redirect URI is `https://app.test`. Click the buggy line.',
    code: code`
      function checkClient(clients, clientId, redirectUri) {
        const client = clients[clientId];
        if (!client) return false;
        return client.redirectUris.some((u) => redirectUri.startsWith(u));
      }`,
    bugLines: [4],
    hints: ['What strings start with "https://app.test"?'],
    explanation: '`startsWith` accepts any URL that begins with the registered string, including other hosts such as `app.test.evil.net`. Line 4 must use exact matching: `client.redirectUris.includes(redirectUri)`.',
    skills: ['debugging', 'authentication'],
  }),
  fnEx({
    slug: 'resolve-redirect',
    title: 'Resolve the redirect URI',
    prompt: 'Export `resolveRedirect(registered, requested)` for an authorization server. `registered` is the client\'s array of redirect URIs. If `requested` is `undefined`, return the only registered URI when there is exactly one, else `null`. Otherwise return `requested` only if it **exactly** equals a registered URI, else `null`.',
    fn: 'resolveRedirect',
    cases: [
      { args: [['https://app.test/cb'], 'https://app.test/cb'], expect: 'https://app.test/cb' },
      { args: [['https://app.test/cb'], 'https://app.test/cb/'], expect: null },
      { args: [['https://app.test/cb'], 'https://app.test/cb?x=1'], expect: null },
      { args: [['https://app.test/cb'], 'https://APP.test/cb'], expect: null },
      { args: [['https://app.test/cb']], expect: 'https://app.test/cb' },
      { args: [['https://a.test/cb', 'https://b.test/cb']], expect: null },
      { args: [['https://a.test/cb', 'https://b.test/cb'], 'https://b.test/cb'], expect: 'https://b.test/cb' },
    ],
    starter: S('resolveRedirect(registered, requested)'),
    solution: code`
      export function resolveRedirect(registered, requested) {
        if (requested === undefined) return registered.length === 1 ? registered[0] : null;
        return registered.includes(requested) ? requested : null;
      }
    `,
    hints: ['`Array#includes` is an exact string comparison.'],
    explanation: 'Exact matching is deliberately unforgiving: a trailing slash, an extra query parameter, or a case change all fail. Every "convenient" relaxation has been used in real attacks to redirect codes to attacker-controlled pages.',
    skills: ['authentication', 'crud-validation'],
  }),
  matchEx({
    slug: 'match-oauth-roles',
    title: 'OAuth roles',
    prompt: 'Match each OAuth role with an example in "Sign in with ExampleID" for app.test.',
    pairs: [
      ['Resource owner', 'Ana, who approves the consent screen'],
      ['Client', 'The app.test server'],
      ['Authorization server', 'id.example.com /authorize and /token'],
      ['Resource server', 'The API that accepts the access token'],
    ],
    explanation: 'The client asks, the resource owner approves, the authorization server issues tokens, and the resource server honors them. Keeping these straight explains who must validate what.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'parse-token-response',
    title: 'Read the token response',
    prompt: "Export `parseTokenResponse(json, now)` (now in ms). If `json.error` exists, return `{ error: json.error }`. If `access_token` is not a non-empty string or `token_type` is not `bearer` (case-insensitive), return `{ error: 'invalid-response' }`. Otherwise return `{ accessToken, expiresAt, refreshToken, scopes }` where `expiresAt = now + expires_in * 1000` (or `null` without `expires_in`), `refreshToken` is the value or `null`, and `scopes` is `scope` split on spaces (or `[]`).",
    fn: 'parseTokenResponse',
    cases: [
      { args: [{ access_token: 'at1', token_type: 'Bearer', expires_in: 3600, refresh_token: 'rt1', scope: 'openid email' }, 1000], expect: { accessToken: 'at1', expiresAt: 3601000, refreshToken: 'rt1', scopes: ['openid', 'email'] } },
      { args: [{ access_token: 'at2', token_type: 'bearer' }, 0], expect: { accessToken: 'at2', expiresAt: null, refreshToken: null, scopes: [] } },
      { args: [{ error: 'invalid_grant', error_description: 'code expired' }, 0], expect: { error: 'invalid_grant' } },
      { args: [{ access_token: 'at3', token_type: 'mac' }, 0], expect: { error: 'invalid-response' } },
      { args: [{ token_type: 'Bearer' }, 0], expect: { error: 'invalid-response' } },
    ],
    starter: S('parseTokenResponse(json, now)'),
    solution: code`
      export function parseTokenResponse(json, now) {
        if (json.error) return { error: json.error };
        if (typeof json.access_token !== 'string' || !json.access_token) return { error: 'invalid-response' };
        if (String(json.token_type).toLowerCase() !== 'bearer') return { error: 'invalid-response' };
        return {
          accessToken: json.access_token,
          expiresAt: json.expires_in ? now + json.expires_in * 1000 : null,
          refreshToken: json.refresh_token ?? null,
          scopes: json.scope ? json.scope.split(' ') : [],
        };
      }
    `,
    hints: ['Turn the relative `expires_in` into an absolute time right away.'],
    explanation: 'Converting `expires_in` to an absolute timestamp at receipt time avoids drift bugs later. Validating `token_type` makes sure the client will send the token the way the server expects (as a Bearer header).',
    skills: ['tokens', 'crud-validation'],
  }),
  codeEx({
    slug: 'auth-server',
    title: 'Challenge: simulate an authorization server',
    difficulty: 3,
    prompt:
      'Export `createAuthServer({ clients, clock, newCode, newToken })`. `clients` maps client id to `{ secret, redirectUris }`. Codes live 60 000 ms. Return:\n\n' +
      "- `authorize(params, userId)` where params has `response_type, client_id, redirect_uri, scope, state`. Unknown client or a redirect URI that is not an **exact** registered match: return `{ error: 'invalid_request' }` and never redirect. `response_type` other than `code`: `{ redirect: redirect_uri + '?error=unsupported_response_type&state=' + state }`. Otherwise store a code (from `newCode()`) and return `{ redirect: redirect_uri + '?code=' + code + '&state=' + state }`.\n" +
      "- `token(params)` with `grant_type, code, redirect_uri, client_id, client_secret`: wrong grant type → `{ status: 400, error: 'unsupported_grant_type' }`; unknown client or wrong secret → `{ status: 401, error: 'invalid_client' }`; unknown, expired (`now >= issuedAt + 60000`), already-used code, or a code issued to another client or redirect URI → `{ status: 400, error: 'invalid_grant' }`. If a used code is presented again, also **revoke** the token it produced. Success: mark the code used and return `{ status: 200, body: { access_token, token_type: 'Bearer', expires_in: 3600, scope } }` with `access_token` from `newToken()`.\n" +
      '- `introspect(token)`: `{ active: true, userId, clientId, scope }` for a live token, else `{ active: false }`.\n\n' +
      'Assume test values need no URL escaping.',
    starter: S('createAuthServer({ clients, clock, newCode, newToken })'),
    solution: code`
      export function createAuthServer({ clients, clock, newCode, newToken }) {
        const codes = new Map();
        const tokens = new Map();
        return {
          authorize({ response_type, client_id, redirect_uri, scope, state }, userId) {
            const client = clients[client_id];
            if (!client || !client.redirectUris.includes(redirect_uri)) return { error: 'invalid_request' };
            if (response_type !== 'code') return { redirect: redirect_uri + '?error=unsupported_response_type&state=' + state };
            const code = newCode();
            codes.set(code, { clientId: client_id, redirectUri: redirect_uri, userId, scope, issuedAt: clock.now(), used: false, token: null });
            return { redirect: redirect_uri + '?code=' + code + '&state=' + state };
          },
          token({ grant_type, code, redirect_uri, client_id, client_secret }) {
            if (grant_type !== 'authorization_code') return { status: 400, error: 'unsupported_grant_type' };
            const client = clients[client_id];
            if (!client || client.secret !== client_secret) return { status: 401, error: 'invalid_client' };
            const rec = codes.get(code);
            if (!rec) return { status: 400, error: 'invalid_grant' };
            if (rec.used) {
              if (rec.token) tokens.delete(rec.token);
              return { status: 400, error: 'invalid_grant' };
            }
            if (clock.now() >= rec.issuedAt + 60000 || rec.clientId !== client_id || rec.redirectUri !== redirect_uri)
              return { status: 400, error: 'invalid_grant' };
            rec.used = true;
            const access = newToken();
            rec.token = access;
            tokens.set(access, { userId: rec.userId, clientId: rec.clientId, scope: rec.scope });
            return { status: 200, body: { access_token: access, token_type: 'Bearer', expires_in: 3600, scope: rec.scope } };
          },
          introspect(token) {
            const t = tokens.get(token);
            return t ? { active: true, ...t } : { active: false };
          },
        };
      }
    `,
    tests: [
      t('the happy path', `${has('createAuthServer')} ${CLOCK}
        const clock = makeClock(0); let c = 0, k = 0;
        const as = mod.createAuthServer({ clients: { app: { secret: 's', redirectUris: ['https://app.test/cb'] } }, clock, newCode: () => 'code' + (++c), newToken: () => 'tok' + (++k) });
        const r = as.authorize({ response_type: 'code', client_id: 'app', redirect_uri: 'https://app.test/cb', scope: 'openid', state: 'xyz' }, 'u1');
        assert.deepStrictEqual(r, { redirect: 'https://app.test/cb?code=code1&state=xyz' });
        const res = as.token({ grant_type: 'authorization_code', code: 'code1', redirect_uri: 'https://app.test/cb', client_id: 'app', client_secret: 's' });
        assert.deepStrictEqual(res, { status: 200, body: { access_token: 'tok1', token_type: 'Bearer', expires_in: 3600, scope: 'openid' } });
        assert.deepStrictEqual(as.introspect('tok1'), { active: true, userId: 'u1', clientId: 'app', scope: 'openid' });
        assert.deepStrictEqual(as.introspect('nope'), { active: false });`),
      t('authorize never redirects to unregistered URIs', `${has('createAuthServer')} ${CLOCK}
        const as = mod.createAuthServer({ clients: { app: { secret: 's', redirectUris: ['https://app.test/cb'] } }, clock: makeClock(0), newCode: () => 'c', newToken: () => 't' });
        assert.deepStrictEqual(as.authorize({ response_type: 'code', client_id: 'app', redirect_uri: 'https://app.test/cb.evil.net', scope: 'x', state: 's' }, 'u1'), { error: 'invalid_request' });
        assert.deepStrictEqual(as.authorize({ response_type: 'code', client_id: 'ghost', redirect_uri: 'https://app.test/cb', scope: 'x', state: 's' }, 'u1'), { error: 'invalid_request' });
        assert.deepStrictEqual(as.authorize({ response_type: 'token', client_id: 'ghost', redirect_uri: 'https://evil.example/cb', scope: 'x', state: 's' }, 'u1'), { error: 'invalid_request' }, 'never redirect, even with an error, before the client and redirect_uri are checked');
        assert.deepStrictEqual(as.authorize({ response_type: 'token', client_id: 'app', redirect_uri: 'https://app.test/cb', scope: 'x', state: 's1' }, 'u1'), { redirect: 'https://app.test/cb?error=unsupported_response_type&state=s1' });`),
      t('token endpoint checks', `${has('createAuthServer')} ${CLOCK}
        const clock = makeClock(0); let c = 0;
        const clients = { app: { secret: 's', redirectUris: ['https://app.test/cb', 'https://app.test/cb2'] }, other: { secret: 'o', redirectUris: ['https://other.test/cb'] } };
        const as = mod.createAuthServer({ clients, clock, newCode: () => 'code' + (++c), newToken: () => 'tok' });
        as.authorize({ response_type: 'code', client_id: 'app', redirect_uri: 'https://app.test/cb', scope: 'x', state: 's' }, 'u1');
        const base = { grant_type: 'authorization_code', code: 'code1', redirect_uri: 'https://app.test/cb', client_id: 'app', client_secret: 's' };
        assert.deepStrictEqual(as.token({ ...base, grant_type: 'password' }), { status: 400, error: 'unsupported_grant_type' });
        assert.deepStrictEqual(as.token({ ...base, client_secret: 'wrong' }), { status: 401, error: 'invalid_client' });
        assert.deepStrictEqual(as.token({ ...base, client_id: 'other', client_secret: 'o' }), { status: 400, error: 'invalid_grant' }, 'code belongs to another client');
        assert.deepStrictEqual(as.token({ ...base, redirect_uri: 'https://app.test/cb2' }), { status: 400, error: 'invalid_grant' }, 'redirect mismatch');
        assert.deepStrictEqual(as.token({ ...base, code: 'nope' }), { status: 400, error: 'invalid_grant' });
        clock.set(60000);
        assert.deepStrictEqual(as.token(base), { status: 400, error: 'invalid_grant' }, 'expired');`),
      t('code replay revokes the issued token', `${has('createAuthServer')} ${CLOCK}
        const as = mod.createAuthServer({ clients: { app: { secret: 's', redirectUris: ['https://app.test/cb'] } }, clock: makeClock(0), newCode: () => 'code1', newToken: () => 'tok1' });
        as.authorize({ response_type: 'code', client_id: 'app', redirect_uri: 'https://app.test/cb', scope: 'x', state: 's' }, 'u1');
        const base = { grant_type: 'authorization_code', code: 'code1', redirect_uri: 'https://app.test/cb', client_id: 'app', client_secret: 's' };
        assert.equal(as.token(base).status, 200);
        assert.equal(as.introspect('tok1').active, true);
        assert.deepStrictEqual(as.token(base), { status: 400, error: 'invalid_grant' });
        assert.deepStrictEqual(as.introspect('tok1'), { active: false });`),
    ],
    hints: ['Store each code with everything you must re-check: client, redirect URI, user, scope, issue time, used flag, and the token it produced.', 'Check client authentication before looking at the code.'],
    explanation: 'Writing the server side shows why each client-side rule exists: exact redirect matching keeps codes from leaving, binding codes to client and redirect URI stops cross-client use, and revoking tokens on code replay limits the damage when a code leaks and two parties race to redeem it.',
    skills: ['authentication', 'tokens'],
  }),
  codeEx({
    slug: 'oauth-client',
    title: 'The client side of the flow',
    reviewOf: ref(M, 'authorization-code', 'auth-server'),
    prompt:
      'Export `createOAuthClient({ authorizeEndpoint, clientId, redirectUri, newState, exchange })`. `exchange(code)` simulates the back-channel token call and returns a tokens object. Return:\n\n' +
      "- `begin()`: generate a state with `newState()`, remember it as pending (several flows may be pending at once, e.g. two tabs), and return `{ url, state }` where url is `authorizeEndpoint + '?response_type=code&client_id=' + clientId + '&redirect_uri=' + redirectUri + '&state=' + state`.\n" +
      "- `finish(callbackUrl)`: parse with `URL`. If the `state` is not pending, return `{ error: 'state-mismatch' }`. Otherwise remove it from pending (single use) and return `{ error }` for an `error` parameter, `{ error: 'missing-code' }` with no code, or `{ tokens: exchange(code) }`.\n\n" +
      'Assume values need no URL escaping.',
    starter: S('createOAuthClient({ authorizeEndpoint, clientId, redirectUri, newState, exchange })'),
    solution: code`
      export function createOAuthClient({ authorizeEndpoint, clientId, redirectUri, newState, exchange }) {
        const pending = new Set();
        return {
          begin() {
            const state = newState();
            pending.add(state);
            const url = authorizeEndpoint + '?response_type=code&client_id=' + clientId + '&redirect_uri=' + redirectUri + '&state=' + state;
            return { url, state };
          },
          finish(callbackUrl) {
            const params = new URL(callbackUrl).searchParams;
            const state = params.get('state');
            if (!state || !pending.has(state)) return { error: 'state-mismatch' };
            pending.delete(state);
            if (params.has('error')) return { error: params.get('error') };
            const code = params.get('code');
            if (!code) return { error: 'missing-code' };
            return { tokens: exchange(code) };
          },
        };
      }
    `,
    tests: [
      t('begin and finish', `${has('createOAuthClient')}
        let n = 0; const exchanged = [];
        const client = mod.createOAuthClient({ authorizeEndpoint: 'https://id.test/authorize', clientId: 'app', redirectUri: 'https://app.test/cb', newState: () => 'st' + (++n), exchange: (code) => { exchanged.push(code); return { access_token: 'at-' + code }; } });
        assert.deepStrictEqual(client.begin(), { url: 'https://id.test/authorize?response_type=code&client_id=app&redirect_uri=https://app.test/cb&state=st1', state: 'st1' });
        assert.deepStrictEqual(client.finish('https://app.test/cb?code=c1&state=st1'), { tokens: { access_token: 'at-c1' } });
        assert.deepStrictEqual(client.finish('https://app.test/cb?code=c1&state=st1'), { error: 'state-mismatch' }, 'state is single-use');
        assert.deepStrictEqual(exchanged, ['c1']);`),
      t('parallel flows and failures', `${has('createOAuthClient')}
        let n = 0; let calls = 0;
        const client = mod.createOAuthClient({ authorizeEndpoint: 'https://id.test/authorize', clientId: 'app', redirectUri: 'https://app.test/cb', newState: () => 'st' + (++n), exchange: () => { calls++; return {}; } });
        client.begin(); client.begin();
        assert.deepStrictEqual(client.finish('https://app.test/cb?code=x&state=forged'), { error: 'state-mismatch' });
        assert.deepStrictEqual(client.finish('https://app.test/cb?code=x'), { error: 'state-mismatch' });
        assert.deepStrictEqual(client.finish('https://app.test/cb?error=access_denied&state=st2'), { error: 'access_denied' });
        assert.deepStrictEqual(client.finish('https://app.test/cb?state=st1'), { error: 'missing-code' });
        assert.deepStrictEqual(client.finish('https://app.test/cb?code=x&state=st1'), { error: 'state-mismatch' }, 'consumed by the failed attempt');
        assert.equal(calls, 0);`),
    ],
    hints: ['A `Set` of pending states supports several tabs at once.', 'Remove the state as soon as it is matched, even if the rest of the callback fails.'],
    explanation: 'This is the same flow seen from the client: state binds the callback to a flow this browser started, and single use stops replays. Supporting several pending states avoids breaking users who open sign-in in two tabs.',
    skills: ['authentication', 'closures'],
  }),
  explainBack({
    slug: 'explain-code-flow',
    title: 'Explain it: why a code, then a back channel',
    prompt: 'explain why the authorization-code flow sends a short-lived code through the browser instead of the token, and what the `state` parameter protects.',
    points: [
      ['front-back', 'The browser (front channel) only carries a single-use code; the token is fetched server to server with the client secret (back channel).'],
      ['state-csrf', '`state` binds the callback to a flow this browser started, so an attacker cannot inject their own code (login CSRF).'],
    ],
    answer: 'URLs leak through history, logs and Referer headers, so the browser only carries a code that is single-use, short-lived and worthless without the client secret; the token comes back on a direct server-to-server call. state is a random value saved in the session and checked on the callback, so a forged callback is rejected.',
    explanation: 'Front channel for redirects, back channel for secrets: that split is the core of OAuth. state is the flow\'s CSRF token.',
  }),
]);

// ---------- Lesson 2: PKCE and OIDC ----------

const RFC_VERIFIER = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';

function claimProblems(c, { issuer, clientId, nonce, now, skewSec = 0 }) {
  const out = [];
  if (c.iss !== issuer) out.push('iss');
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!aud.includes(clientId)) out.push('aud');
  if (Array.isArray(c.aud) && c.aud.length > 1 && c.azp !== clientId) out.push('azp');
  if (!(typeof c.exp === 'number' && now < c.exp + skewSec)) out.push('exp');
  if (typeof c.iat !== 'number' || c.iat > now + skewSec) out.push('iat');
  if (c.nonce !== nonce) out.push('nonce');
  return out;
}

const pkceOidc = lesson('pkce-oidc', 'PKCE and OpenID Connect ID tokens', `
## PKCE: protecting the code without a secret

Mobile apps and single-page apps cannot keep a client secret, because anyone can read the bundle. Without a secret, an intercepted code (via a malicious app registered for the same URL scheme, for example) could be redeemed by the attacker. **PKCE** (Proof Key for Code Exchange, "pixy") fixes that, and current guidance recommends it for every client, confidential ones included.

1. The client makes a random **code_verifier**: 43 to 128 characters from \`A-Z a-z 0-9 - . _ ~\`.
2. It sends \`code_challenge = base64url(sha256(verifier))\` and \`code_challenge_method=S256\` with the authorize request.
3. At the token endpoint it sends the **verifier**. The server hashes it and compares it with the stored challenge.

An attacker who steals the code does not have the verifier, and the challenge cannot be reversed.

## OIDC: who is the user?

An access token says "the bearer may call this API." It does not reliably say *who* the user is. With scope \`openid\`, the token response also contains an **ID token**: a signed JWT with claims about the login. Before trusting it, the client must check:

| claim | check |
|---|---|
| signature | verifies with the provider's key; \`alg\` is the expected one, never \`none\` |
| \`iss\` | exactly the provider's issuer URL |
| \`aud\` | contains your client id (and \`azp\` is you if there are several audiences) |
| \`exp\` / \`iat\` | not expired, not issued in the future (allow small clock skew) |
| \`nonce\` | equals the nonce you sent in the authorize request, which stops token replay |

Identify users by the pair **(\`iss\`, \`sub\`)**. \`sub\` is the provider's stable user id. Email addresses change and can be reused, so linking accounts by email can hand one person's account to another.

Real providers sign with RS256 or ES256 and publish public keys; this lesson uses **HS256 with a shared secret** so everything runs locally with \`createHmac\`. The claim checks are identical.

### Worked example: computing a PKCE challenge

\`\`\`js
const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const challenge = createHash('sha256').update(verifier).digest('base64url');
// 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
\`\`\`

This is the example from RFC 7636. Hash the ASCII verifier with SHA-256 and encode the 32 bytes as base64url without padding. The server stores the challenge with the code; later it hashes the presented verifier the same way and compares.

### Common mistakes

- Using \`code_challenge_method=plain\`, which sends the verifier itself.
- Accepting \`alg: "none"\` or letting the token's header choose the algorithm.
- Skipping the \`aud\` check, so a token minted for another app logs users into yours.
- Linking an OIDC login to an existing account just because the email matches.
`, [
  quiz({
    slug: 'quiz-pkce-purpose',
    prompt: 'A mobile app uses the authorization-code flow without a client secret. What does PKCE protect against?',
    options: [
      'An attacker who intercepted the authorization code redeeming it themselves',
      'Phishing pages that imitate the provider\'s login screen to steal passwords',
      'XSS in the single-page app reading the access token out of the browser\'s local storage',
      'Access tokens that expired being replayed against the API'
    ],
    answer: 0,
    hints: ['What does the attacker need besides the code?'],
    skills: ['authentication'],
    explanation: 'PKCE binds the code to a secret that only the legitimate app instance generated, at runtime, for this one flow. A stolen code without the matching verifier is worthless at the token endpoint.',
  }),
  outputEx({
    slug: 'output-pkce-rfc',
    title: 'The RFC 7636 example',
    code: code`
      import { createHash } from 'node:crypto';
      const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      console.log(verifier.length, challenge.length);
      console.log(challenge);`,
    hints: ['A SHA-256 digest is 32 bytes; base64url encodes 3 bytes as 4 characters, without padding.'],
    explanation: 'The verifier is 43 characters, the minimum allowed. The challenge is always 43 characters because 32 bytes encode to 43 base64url characters without padding, and it matches the value printed in RFC 7636.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'code-challenge',
    title: 'Compute an S256 code challenge',
    difficulty: 1,
    prompt: 'Export `codeChallenge(verifier)` returning `base64url(sha256(verifier))`.',
    fn: 'codeChallenge',
    cases: [
      { args: [RFC_VERIFIER], expect: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM' },
      { args: ['a'.repeat(43)], expect: sha256b64url('a'.repeat(43)) },
      { args: ['M25iVXpKU3puUjFaYWg3T1NDTDQtcW1ROUY5YXlwalNoc0hhakxifmZHag'], expect: sha256b64url('M25iVXpKU3puUjFaYWg3T1NDTDQtcW1ROUY5YXlwalNoc0hhakxifmZHag') },
    ],
    starter: S('codeChallenge(verifier)', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      export function codeChallenge(verifier) {
        return createHash('sha256').update(verifier).digest('base64url');
      }
    `,
    hints: ['`digest("base64url")` produces unpadded base64url directly.'],
    explanation: 'The first case is the official RFC vector, so passing it means your encoding is exactly right. Plain base64 would use `+` and `/` and add `=` padding, and the server comparison would fail.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'valid-verifier',
    title: 'Validate a code_verifier',
    difficulty: 1,
    prompt: 'Export `isValidVerifier(v)` returning `true` only for strings of 43 to 128 characters drawn from `A-Z`, `a-z`, `0-9`, `-`, `.`, `_`, `~`.',
    fn: 'isValidVerifier',
    cases: [
      { args: [RFC_VERIFIER], expect: true },
      { args: ['a'.repeat(42)], expect: false },
      { args: ['a'.repeat(128)], expect: true },
      { args: ['a'.repeat(129)], expect: false },
      { args: ['a'.repeat(42) + '+'], expect: false },
      { args: ['~._-'.repeat(11)], expect: true },
      { args: [12345], expect: false },
    ],
    starter: S('isValidVerifier(v)'),
    solution: code`
      export function isValidVerifier(v) {
        return typeof v === 'string' && /^[A-Za-z0-9\\-._~]{43,128}$/.test(v);
      }
    `,
    hints: ['One anchored regex with a `{43,128}` quantifier does it.'],
    explanation: 'The length floor guarantees enough entropy (43 characters of the unreserved set is about 256 bits when generated randomly), and the character set keeps the verifier URL-safe without escaping.',
    skills: ['authentication', 'regex-basics'],
  }),
  stepsEx({
    slug: 'worked-id-token',
    title: 'Validating an ID token',
    prompt: 'Your app (client id `app-123`) receives an ID token after sign-in. You sent `nonce=n-0S6`. Walk through validation.',
    tier: 'core',
    steps: [
      { text: 'Split the JWT into header, payload, and signature. The header says `{"alg":"HS256"}`. Recompute HMAC-SHA256 over `header.payload` with the shared key and compare in constant time. It matches.',
        question: 'Another token arrives with header `{"alg":"none"}` and an empty signature. Accept it?', options: ['No: only the expected algorithm is allowed', 'Yes: with alg none there is no signature to check', 'Yes, but only if the payload claims all pass'], answer: 0 },
      { text: 'The algorithm comes from **your configuration**, never from the token. `none` is always rejected. Now the claims: `iss` is `https://id.example.com`, exactly the configured issuer.',
        question: 'The token\'s `aud` is `"other-app"`. Is that acceptable if the signature is valid?', options: ['No: it was minted for a different client', 'Yes: the provider signed it, so every client may trust it', 'Yes, as long as the sub matches a user'], answer: 0 },
      { text: 'A valid signature only proves the provider issued it, perhaps to another app. If you accepted it, any app that can obtain ID tokens for its users could log those users into **your** app. `aud` must include `app-123`.',
        question: 'Everything checks out except `nonce`, which is missing. What now?', options: ['Reject: the nonce is what ties the token to this login', 'Accept: the nonce is an optional claim in OpenID Connect', 'Accept, but store the token so it cannot be replayed'], answer: 0 },
      { text: 'You sent a nonce, so the token must echo it. A missing or different nonce suggests a token replayed from another session. Finally, compare `exp` and `iat` against the clock (allowing a little skew), then identify the user by `iss` + `sub`.' },
    ],
    hints: ['Each claim answers a different "is this token for me, now?" question.'],
    explanation: 'Signature, issuer, audience, time, and nonce each close a separate attack. The order matters too: verify the signature before trusting any claim.',
    skills: ['tokens', 'authentication'],
  }),
  fnEx({
    slug: 'parse-jwt',
    title: 'Decode a JWT (without trusting it)',
    prompt: 'Export `parseJwt(token)` returning `{ header, payload, signature }` where header and payload are the JSON-decoded base64url segments and signature is the raw third segment. Return `null` if there are not exactly three segments or either JSON segment fails to decode or parse.',
    fn: 'parseJwt',
    cases: [
      { args: [ID_OK], expect: { header: { alg: 'HS256', typ: 'JWT' }, payload: CLAIMS, signature: ID_OK.split('.')[2] } },
      { args: [ID_NONE], expect: { header: { alg: 'none' }, payload: CLAIMS, signature: '' } },
      { args: ['a.b'], expect: null },
      { args: ['%%%.e30.sig'], expect: null },
      { args: ['e30.bm90IGpzb24.sig'], expect: null },
    ],
    starter: S('parseJwt(token)'),
    solution: code`
      const decode = (seg) => JSON.parse(Buffer.from(seg, 'base64url').toString('utf8'));

      export function parseJwt(token) {
        const parts = String(token).split('.');
        if (parts.length !== 3) return null;
        try {
          return { header: decode(parts[0]), payload: decode(parts[1]), signature: parts[2] };
        } catch {
          return null;
        }
      }
    `,
    hints: ['Wrap both JSON decodes in one try/catch.'],
    explanation: 'Decoding is not verification: the `alg: none` token parses fine. This function only gives you the pieces; the next exercises decide whether to trust them.',
    skills: ['tokens'],
  }),
  fnEx({
    slug: 'validate-claims',
    title: 'Validate ID token claims',
    prompt:
      "Export `idTokenProblems(claims, { issuer, clientId, nonce, now, skewSec = 0 })` (times in seconds). Return an array of failed checks in this order: `'iss'` (not equal to issuer); `'aud'` (`aud`, a string or array, does not include clientId); `'azp'` (`aud` is an array with more than one entry and `azp !== clientId`); `'exp'` (missing, or `now >= exp + skewSec`); `'iat'` (missing, or `iat > now + skewSec`); `'nonce'` (not equal to nonce).",
    fn: 'idTokenProblems',
    cases: (() => {
      const opts = { issuer: ISS, clientId: 'app-123', nonce: 'n-0S6_WzA2Mj', now: 1500 };
      const list = [
        [CLAIMS, opts],
        [{ ...CLAIMS, iss: 'https://id.example.com/' }, opts],
        [{ ...CLAIMS, aud: ['app-123', 'analytics'], azp: 'analytics' }, opts],
        [{ ...CLAIMS, aud: ['app-123', 'analytics'], azp: 'app-123' }, opts],
        [{ ...CLAIMS, aud: ['app-123'] }, opts],
        [CLAIMS, { ...opts, now: 2000 }],
        [CLAIMS, { ...opts, now: 2000, skewSec: 30 }],
        [{ ...CLAIMS, iat: 1530 }, { ...opts, skewSec: 60 }],
        [{ ...CLAIMS, iat: 1530 }, opts],
        [{ ...CLAIMS, iat: 1560 }, { ...opts, skewSec: 60 }],
        [{ iss: ISS, aud: 'x' }, opts],
      ];
      return list.map(([c, o]) => ({ args: [c, o], expect: claimProblems(c, o) }));
    })(),
    starter: S('idTokenProblems(claims, { issuer, clientId, nonce, now, skewSec = 0 })'),
    solution: code`
      export function idTokenProblems(c, { issuer, clientId, nonce, now, skewSec = 0 }) {
        const out = [];
        if (c.iss !== issuer) out.push('iss');
        const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
        if (!aud.includes(clientId)) out.push('aud');
        if (Array.isArray(c.aud) && c.aud.length > 1 && c.azp !== clientId) out.push('azp');
        if (!(typeof c.exp === 'number' && now < c.exp + skewSec)) out.push('exp');
        if (typeof c.iat !== 'number' || c.iat > now + skewSec) out.push('iat');
        if (c.nonce !== nonce) out.push('nonce');
        return out;
      }
    `,
    hints: ['Normalize `aud` to an array first.', 'A trailing slash makes a different issuer; compare exactly.'],
    explanation: 'Returning every failed check (rather than the first) makes logs useful when debugging a misconfigured provider. Skew tolerance absorbs small clock differences between your servers and the provider\'s without accepting genuinely stale tokens.',
    skills: ['tokens', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-hs256',
    title: 'Check an HS256 signature',
    prompt: 'Arrange the lines into `signatureOk(token, key)`. Assume `safeEqual(a, b)` compares strings in constant time.',
    lines: [
      'function signatureOk(token, key) {',
      "  const [h, p, sig] = token.split('.');",
      "  const header = JSON.parse(Buffer.from(h, 'base64url').toString());",
      "  if (header.alg !== 'HS256') return false;",
      "  const expected = createHmac('sha256', key).update(h + '.' + p).digest('base64url');",
      '  return safeEqual(sig, expected);',
      '}',
    ],
    distractors: ["  if (header.alg === 'none') return true;"],
    hints: ['The signed input is the first two segments joined by a dot.'],
    explanation: 'The algorithm is pinned to HS256 before any cryptography runs, and the MAC covers `header.payload` exactly as transmitted. The distractor is the infamous "alg none" bypass.',
    skills: ['tokens'],
  }),
  spotEx({
    slug: 'spot-link-by-email',
    title: 'Account takeover via a second provider',
    prompt: 'An attacker creates an account at a small OIDC provider using the victim\'s email address (unverified), signs in to your app with it, and lands in the victim\'s existing account. Click the buggy line.',
    code: code`
      function findOrCreate(db, claims) {
        const key = claims.iss + '|' + claims.sub;
        const linked = db.identities.get(key);
        if (linked) return linked;
        const byEmail = db.users.find((u) => u.email === claims.email);
        if (byEmail) return byEmail.id;
        return db.createUser(claims.email, key);
      }`,
    bugLines: [6],
    hints: ['Who controls `claims.email` at a provider you do not run?'],
    explanation: 'Line 6 hands over an existing account to anyone presenting a token with the same email, from any provider, verified or not. The lookup on line 5 is harmless by itself; returning its result is the bug. Accounts should be linked only by `iss + sub`, or explicitly by a user who is already logged in.',
    skills: ['debugging', 'authentication'],
  }),
  codeEx({
    slug: 'find-or-create-user',
    title: 'Find or create a user from OIDC claims',
    prompt:
      "Export `findOrCreateUser(db, claims)`. `db` is `{ users: Map(id → { id, email, emailVerified }), identities: Map('iss|sub' → userId), newId() }`.\n\n" +
      "- If `identities` has `claims.iss + '|' + claims.sub`: return `{ userId, created: false }`.\n" +
      "- Else, if any user already has `claims.email`: return `{ error: 'email-in-use' }`. The user must log in first and link the provider explicitly.\n" +
      '- Else create `{ id: newId(), email: claims.email, emailVerified: claims.email_verified === true }`, store the identity, and return `{ userId, created: true }`.',
    starter: S('findOrCreateUser(db, claims)'),
    solution: code`
      export function findOrCreateUser(db, claims) {
        const key = claims.iss + '|' + claims.sub;
        const existing = db.identities.get(key);
        if (existing !== undefined) return { userId: existing, created: false };
        for (const u of db.users.values()) if (u.email === claims.email) return { error: 'email-in-use' };
        const id = db.newId();
        db.users.set(id, { id, email: claims.email, emailVerified: claims.email_verified === true });
        db.identities.set(key, id);
        return { userId: id, created: true };
      }
    `,
    tests: [
      t('creates once, then finds by iss + sub', `${has('findOrCreateUser')}
        let n = 0; const db = { users: new Map(), identities: new Map(), newId: () => 'u' + (++n) };
        const claims = { iss: 'https://id.a', sub: '42', email: 'ana@x.com', email_verified: true };
        assert.deepStrictEqual(mod.findOrCreateUser(db, claims), { userId: 'u1', created: true });
        assert.deepStrictEqual(db.users.get('u1'), { id: 'u1', email: 'ana@x.com', emailVerified: true });
        assert.deepStrictEqual(mod.findOrCreateUser(db, { ...claims, email: 'ana@new.com' }), { userId: 'u1', created: false }, 'email changes do not matter');`),
      t('same sub at another issuer is a different identity', `${has('findOrCreateUser')}
        let n = 0; const db = { users: new Map(), identities: new Map(), newId: () => 'u' + (++n) };
        mod.findOrCreateUser(db, { iss: 'https://id.a', sub: '42', email: 'ana@x.com', email_verified: true });
        assert.deepStrictEqual(mod.findOrCreateUser(db, { iss: 'https://id.b', sub: '42', email: 'ben@x.com' }), { userId: 'u2', created: true });
        assert.equal(db.users.get('u2').emailVerified, false, 'missing email_verified is not true');`),
      t('never auto-links by email', `${has('findOrCreateUser')}
        let n = 0; const db = { users: new Map([['u0', { id: 'u0', email: 'ana@x.com', emailVerified: true }]]), identities: new Map(), newId: () => 'u' + (++n) };
        assert.deepStrictEqual(mod.findOrCreateUser(db, { iss: 'https://evil.idp', sub: 'x', email: 'ana@x.com', email_verified: true }), { error: 'email-in-use' });
        assert.equal(db.identities.size, 0); assert.equal(db.users.size, 1);`),
    ],
    hints: ['The identity key is the issuer and subject together.', 'Check `!== undefined` so a falsy user id would still count as found.'],
    explanation: 'Keying identities by issuer plus subject is the only stable, provider-guaranteed identifier. Refusing to auto-link on email closes the takeover path from the spot-the-bug exercise while still letting a logged-in user link a provider deliberately.',
    skills: ['authentication', 'authorization'],
  }),
  fillEx({
    slug: 'fill-pkce-params',
    title: 'PKCE parameters',
    prompt: 'Complete the authorize request and the token request for a PKCE flow.',
    template: "// authorize request\nurl.searchParams.set('code_challenge', challenge);\nurl.searchParams.set('code_challenge_method', '___');\n// token request body\nconst body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri, client_id, ___: verifier });",
    blanks: [['S256'], ['code_verifier']],
    hints: ['The method name is "S" plus the hash size.'],
    explanation: '`S256` tells the server to hash the verifier with SHA-256 before comparing. The verifier itself is only revealed at the token endpoint, over the back channel, after the code has already been issued.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'verify-id-token',
    title: 'Challenge: verify an ID token end to end',
    difficulty: 3,
    prompt:
      'Export `verifyIdToken(token, { key, issuer, clientId, nonce, now, skewSec = 0 })` for HS256-signed ID tokens (times in seconds). Return `{ ok: true, claims }` or `{ ok: false, reason }`, checking in order:\n\n' +
      "1. `'malformed'`: not three segments, or header/payload not base64url JSON;\n" +
      "2. `'bad-alg'`: `header.alg !== 'HS256'`;\n" +
      "3. `'bad-signature'`: base64url HMAC-SHA256 of `segment0 + '.' + segment1` with `key` does not match (constant-time, length-checked);\n" +
      "4. claim checks, reporting the **first** failure as the reason: `'iss'`, `'aud'`, `'azp'`, `'exp'`, `'iat'`, `'nonce'`, with the same rules as `idTokenProblems`.",
    starter: S('verifyIdToken(token, { key, issuer, clientId, nonce, now, skewSec = 0 })', "import { createHmac, timingSafeEqual } from 'node:crypto';"),
    solution: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      const decode = (seg) => JSON.parse(Buffer.from(seg, 'base64url').toString('utf8'));

      export function verifyIdToken(token, { key, issuer, clientId, nonce, now, skewSec = 0 }) {
        const parts = String(token).split('.');
        if (parts.length !== 3) return { ok: false, reason: 'malformed' };
        let header, claims;
        try { header = decode(parts[0]); claims = decode(parts[1]); } catch { return { ok: false, reason: 'malformed' }; }
        if (header.alg !== 'HS256') return { ok: false, reason: 'bad-alg' };
        const expected = Buffer.from(createHmac('sha256', key).update(parts[0] + '.' + parts[1]).digest('base64url'));
        const given = Buffer.from(parts[2]);
        if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: 'bad-signature' };
        const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
        if (claims.iss !== issuer) return { ok: false, reason: 'iss' };
        if (!aud.includes(clientId)) return { ok: false, reason: 'aud' };
        if (Array.isArray(claims.aud) && claims.aud.length > 1 && claims.azp !== clientId) return { ok: false, reason: 'azp' };
        if (!(typeof claims.exp === 'number' && now < claims.exp + skewSec)) return { ok: false, reason: 'exp' };
        if (typeof claims.iat !== 'number' || claims.iat > now + skewSec) return { ok: false, reason: 'iat' };
        if (claims.nonce !== nonce) return { ok: false, reason: 'nonce' };
        return { ok: true, claims };
      }
    `,
    tests: [
      t('accepts a valid token', `${has('verifyIdToken')}
        const opts = { key: ${JSON.stringify(KEY)}, issuer: ${JSON.stringify(ISS)}, clientId: 'app-123', nonce: 'n-0S6_WzA2Mj', now: 1500 };
        assert.deepStrictEqual(mod.verifyIdToken(${JSON.stringify(ID_OK)}, opts), { ok: true, claims: ${JSON.stringify(CLAIMS)} });`),
      t('rejects forged and foreign tokens', `${has('verifyIdToken')}
        const opts = { key: ${JSON.stringify(KEY)}, issuer: ${JSON.stringify(ISS)}, clientId: 'app-123', nonce: 'n-0S6_WzA2Mj', now: 1500 };
        assert.deepStrictEqual(mod.verifyIdToken(${JSON.stringify(ID_NONE)}, opts), { ok: false, reason: 'bad-alg' });
        assert.deepStrictEqual(mod.verifyIdToken(${JSON.stringify(ID_WRONG_KEY)}, opts), { ok: false, reason: 'bad-signature' });
        assert.deepStrictEqual(mod.verifyIdToken(${JSON.stringify(ID_TAMPERED)}, opts), { ok: false, reason: 'bad-signature' });
        assert.deepStrictEqual(mod.verifyIdToken(${JSON.stringify(ID_OTHER_AUD)}, opts), { ok: false, reason: 'aud' });
        assert.deepStrictEqual(mod.verifyIdToken('a.b', opts), { ok: false, reason: 'malformed' });
        assert.deepStrictEqual(mod.verifyIdToken('%%.%%.x', opts), { ok: false, reason: 'malformed' });`),
      t('claim checks in order', `${has('verifyIdToken')}
        const opts = { key: ${JSON.stringify(KEY)}, issuer: ${JSON.stringify(ISS)}, clientId: 'app-123', nonce: 'n-0S6_WzA2Mj', now: 1500 };
        const tok = ${JSON.stringify(ID_OK)};
        assert.deepStrictEqual(mod.verifyIdToken(tok, { ...opts, issuer: 'https://other' }), { ok: false, reason: 'iss' });
        assert.deepStrictEqual(mod.verifyIdToken(tok, { ...opts, now: 2000 }), { ok: false, reason: 'exp' });
        assert.equal(mod.verifyIdToken(tok, { ...opts, now: 2000, skewSec: 5 }).ok, true);
        assert.deepStrictEqual(mod.verifyIdToken(tok, { ...opts, now: 900 }), { ok: false, reason: 'iat' });
        assert.deepStrictEqual(mod.verifyIdToken(tok, { ...opts, nonce: 'other' }), { ok: false, reason: 'nonce' });
        assert.deepStrictEqual(mod.verifyIdToken(tok, { ...opts, key: 'wrong' }), { ok: false, reason: 'bad-signature' });
        assert.deepStrictEqual(mod.verifyIdToken(tok, { ...opts, issuer: 'https://other', clientId: 'other' }), { ok: false, reason: 'iss' }, 'iss is checked before aud');
        assert.equal(mod.verifyIdToken(${JSON.stringify(ID_ONE_AUD)}, opts).ok, true, 'a one-entry aud array needs no azp');`),
    ],
    hints: ['Pin the algorithm before computing anything.', 'Reuse your claim checks, but return at the first failure.'],
    explanation: 'The order encodes trust: nothing in the payload is believed until the header is pinned and the signature verifies. After that, each claim answers "is this token meant for this app, this login, right now?" Real providers use RS256 with published keys, but every step after "check the signature" is identical.',
    skills: ['tokens', 'authentication'],
  }),
  codeEx({
    slug: 'verify-logout-token',
    title: 'Verify a back-channel logout token',
    reviewOf: ref(M, 'pkce-oidc', 'verify-id-token'),
    prompt:
      'With OIDC back-channel logout, the provider POSTs a signed **logout token** to your app when the user signs out at the provider. It is a JWT, but its rules differ from an ID token.\n\n' +
      'Export `verifyLogoutToken(token, { key, issuer, clientId })` (HS256). Return `{ ok: true, sub, sid }` (missing ones as `null`) or `{ ok: false, reason }`, checking in order:\n\n' +
      "`'malformed'` (3 segments of base64url JSON), `'bad-alg'` (not HS256), `'bad-signature'`, `'iss'`, `'aud'` (string or array must include clientId), `'missing-event'` (`events` must be an object with the key `http://schemas.openid.net/event/backchannel-logout`), `'nonce-present'` (a logout token must **not** have a `nonce`, which stops an ID token being replayed as a logout token), `'missing-subject'` (needs `sub` or `sid`).",
    starter: S('verifyLogoutToken(token, { key, issuer, clientId })', "import { createHmac, timingSafeEqual } from 'node:crypto';"),
    solution: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      const EVENT = 'http://schemas.openid.net/event/backchannel-logout';
      const decode = (seg) => JSON.parse(Buffer.from(seg, 'base64url').toString('utf8'));

      export function verifyLogoutToken(token, { key, issuer, clientId }) {
        const parts = String(token).split('.');
        if (parts.length !== 3) return { ok: false, reason: 'malformed' };
        let header, c;
        try { header = decode(parts[0]); c = decode(parts[1]); } catch { return { ok: false, reason: 'malformed' }; }
        if (header.alg !== 'HS256') return { ok: false, reason: 'bad-alg' };
        const expected = Buffer.from(createHmac('sha256', key).update(parts[0] + '.' + parts[1]).digest('base64url'));
        const given = Buffer.from(parts[2]);
        if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: 'bad-signature' };
        if (c.iss !== issuer) return { ok: false, reason: 'iss' };
        const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
        if (!aud.includes(clientId)) return { ok: false, reason: 'aud' };
        if (!c.events || typeof c.events !== 'object' || !Object.hasOwn(c.events, EVENT)) return { ok: false, reason: 'missing-event' };
        if (c.nonce !== undefined) return { ok: false, reason: 'nonce-present' };
        if (!c.sub && !c.sid) return { ok: false, reason: 'missing-subject' };
        return { ok: true, sub: c.sub ?? null, sid: c.sid ?? null };
      }
    `,
    tests: [
      t('valid logout tokens', `${has('verifyLogoutToken')}
        const opts = { key: ${JSON.stringify(KEY)}, issuer: ${JSON.stringify(ISS)}, clientId: 'app-123' };
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(LOGOUT_OK)}, opts), { ok: true, sub: null, sid: 'sess-9' });
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(LOGOUT_SUB)}, opts), { ok: true, sub: 'user-42', sid: null });`),
      t('logout-specific rules', `${has('verifyLogoutToken')}
        const opts = { key: ${JSON.stringify(KEY)}, issuer: ${JSON.stringify(ISS)}, clientId: 'app-123' };
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(LOGOUT_NONCE)}, opts), { ok: false, reason: 'nonce-present' });
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(LOGOUT_NOEVENT)}, opts), { ok: false, reason: 'missing-event' });
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(LOGOUT_NOSUBJ)}, opts), { ok: false, reason: 'missing-subject' });
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(LOGOUT_ID)}, opts), { ok: false, reason: 'missing-event' }, 'an ID token is not a logout token');
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(LOGOUT_NONCE_NOSUBJ)}, opts), { ok: false, reason: 'nonce-present' }, 'the nonce rule is checked before the subject rule');`),
      t('signature, issuer, and audience', `${has('verifyLogoutToken')}
        const opts = { key: ${JSON.stringify(KEY)}, issuer: ${JSON.stringify(ISS)}, clientId: 'app-123' };
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(LOGOUT_OK)}, { ...opts, key: 'nope' }), { ok: false, reason: 'bad-signature' });
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(LOGOUT_OK)}, { ...opts, issuer: 'https://x' }), { ok: false, reason: 'iss' });
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(LOGOUT_OK)}, { ...opts, clientId: 'other' }), { ok: false, reason: 'aud' });
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(LOGOUT_OK)}, { ...opts, key: 'nope', issuer: 'https://x' }), { ok: false, reason: 'bad-signature' }, 'nothing in the payload is trusted before the signature');
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(LOGOUT_ID)}, { ...opts, clientId: 'other' }), { ok: false, reason: 'aud' }, 'audience before the event claim');
        assert.deepStrictEqual(mod.verifyLogoutToken(${JSON.stringify(ID_NONE)}, opts), { ok: false, reason: 'bad-alg' });
        assert.deepStrictEqual(mod.verifyLogoutToken('x.y', opts), { ok: false, reason: 'malformed' });`),
    ],
    hints: ['Signature and issuer/audience checks are the same as for ID tokens.', 'Then add the three logout-specific checks in the listed order.'],
    explanation: 'Logout tokens reuse the JWT verification skeleton, then add rules that make them impossible to confuse with ID tokens: a required event claim and a forbidden nonce. Without those, an attacker holding any valid ID token could post it to your logout endpoint and end sessions.',
    skills: ['tokens', 'authentication'],
  }),
  explainBack({
    slug: 'explain-id-token-checks',
    title: 'Explain it: validating an ID token',
    prompt: 'explain what PKCE adds to the code flow, and which checks an ID token must pass after its signature verifies.',
    points: [
      ['pkce', 'PKCE: only the party holding the code_verifier behind the code_challenge can redeem the code, so an intercepted code is useless.'],
      ['claims', 'Pin the algorithm and verify the signature first, then iss, aud (and azp), exp/iat, and the nonce from this login.'],
    ],
    answer: 'PKCE sends a hash of a random verifier with the authorize request and the verifier itself with the token request, so a stolen code cannot be redeemed. After pinning alg and checking the signature, the ID token must have our issuer, our client in aud, a live exp and the nonce we sent.',
    explanation: 'Signature proves who issued the token; the claims prove it was issued for this app, this login, right now.',
    skills: ['tokens', 'authentication'],
  }),
]);

export default module_(M, 'OAuth 2.0 & OpenID Connect (simulated)', [authorizationCode, pkceOidc]);
