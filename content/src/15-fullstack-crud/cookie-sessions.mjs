// Wave 15 round 2 (c07r, rv-reinforce-a 3.10): cookie sessions end to end. The auth-tokens lesson teaches bearer
// tokens only; this lesson walks login → Set-Cookie → protected API → client 401 handling → logout, and the dev
// proxy versus CORS with credentials. The server item runs a real Express app over HTTP (httpEx).
import { lesson, codeEx, httpEx, quiz, outputEx, writtenEx, retrieve, code } from '../_lib.mjs';

const API = (step, title) => `[task-api, step: ${title}](/projects/task-api?step=${step})`;
const WEB = (step, title) => `[task-web, step: ${title}](/projects/task-web?step=${step})`;

// Test prelude for the session server: two users, a hand-driven clock and predictable session ids.
const SETUP = code`
  assert.equal(typeof mod.createApp, 'function', 'export a function named createApp');
  const clock = { t: 1700000000000 };
  let n = 0;
  const deps = {
    users: [{ id: 1, email: 'ada@example.com', passwordHash: 'h:lovelace' }, { id: 2, email: 'grace@example.com', passwordHash: 'h:hopper' }],
    checkPassword: (password, hash) => hash === 'h:' + password,
    now: () => clock.t,
    newId: () => 'sid-' + (++n),
  };
  const firstCookie = (res) => { const h = res.headers['set-cookie']; return Array.isArray(h) ? h[0] : h; };
  const parseSetCookie = (header) => {
    const [pair, ...attrs] = String(header).split(';').map((s) => s.trim());
    const eq = pair.indexOf('=');
    return { name: pair.slice(0, eq), value: pair.slice(eq + 1), attrs: attrs.map((a) => a.toLowerCase()) };
  };
  const login = (client, email, password) => client.post('/session', { json: { email, password } });
`;

const SOLUTION = code`
  import express from 'express';

  const FLAGS = 'HttpOnly; Secure; SameSite=Lax; Path=/';

  function readSid(header) {
    for (const part of String(header ?? '').split(';')) {
      const [name, ...rest] = part.trim().split('=');
      if (name === 'sid') return rest.join('=');
    }
    return null;
  }

  export function createApp({ users, checkPassword, now, newId }) {
    const app = express();
    app.use(express.json());
    const sessions = new Map();

    const current = (req) => {
      const sid = readSid(req.headers.cookie);
      const session = sid ? sessions.get(sid) : undefined;
      if (!session) return null;
      if (session.expiresAt <= now()) {
        sessions.delete(sid);
        return null;
      }
      return session;
    };

    app.post('/session', (req, res) => {
      const { email, password } = req.body ?? {};
      const user = users.find((u) => u.email === email);
      if (!user || !checkPassword(String(password ?? ''), user.passwordHash)) {
        return res.status(401).json({ error: 'invalid_credentials' });
      }
      const sid = newId();
      sessions.set(sid, { userId: user.id, expiresAt: now() + 3600000 });
      res.setHeader('Set-Cookie', 'sid=' + sid + '; ' + FLAGS + '; Max-Age=3600');
      res.status(204).end();
    });

    app.get('/me', (req, res) => {
      const session = current(req);
      if (!session) return res.status(401).json({ error: 'signed_out' });
      const user = users.find((u) => u.id === session.userId);
      res.json({ id: user.id, email: user.email });
    });

    app.delete('/session', (req, res) => {
      const sid = readSid(req.headers.cookie);
      if (sid) sessions.delete(sid);
      res.setHeader('Set-Cookie', 'sid=; ' + FLAGS + '; Max-Age=0');
      res.status(204).end();
    });

    return app;
  }
`;

const sessionRoutes = httpEx({
  slug: 'session-routes',
  title: 'Real Express: sign in, /me and sign out with a cookie',
  tier: 'core',
  skills: ['authentication', 'http-semantics'],
  prompt: code`
    Export \`createApp(deps)\` returning an Express app with cookie sessions. \`deps\` is \`{ users, checkPassword, now, newId }\`: \`users\` is an array of \`{ id, email, passwordHash }\`, \`checkPassword(password, passwordHash)\` returns true or false, \`now()\` returns the time in ms and \`newId()\` returns a fresh random session id. Keep the sessions in a \`Map\` created inside \`createApp\`.

    - \`POST /session\` with JSON \`{ email, password }\`: an unknown email or a wrong password answers **401** \`{ "error": "invalid_credentials" }\` and sets no cookie. Otherwise store \`{ userId, expiresAt: now() + 3600000 }\` under \`newId()\` and answer **204** with the header
      \`Set-Cookie: sid=<id>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600\`.
    - \`GET /me\`: read \`sid\` from the \`Cookie\` request header (it can hold several \`name=value\` pairs separated by \`; \`). A known session with \`expiresAt > now()\` answers **200** \`{ "id", "email" }\` of its user; anything else answers **401** \`{ "error": "signed_out" }\`. Delete a session you find expired.
    - \`DELETE /session\`: delete the session the cookie names (if any) and answer **204** with \`Set-Cookie: sid=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0\`, which tells the browser to drop it.

    The attributes may come in any order. No cookie-parser package: parse the header yourself.
  `,
  starter: code`
    import express from 'express';

    export function createApp({ users, checkPassword, now, newId }) {
      const app = express();
      app.use(express.json());
      const sessions = new Map();
      // your routes here
      return app;
    }
  `,
  solution: SOLUTION,
  tests: [
    {
      name: 'signing in answers 204 with an HttpOnly, Secure, SameSite=Lax session cookie',
      code: SETUP + code`
        await http.serve(await mod.createApp(deps), async (client) => {
          const res = await login(client, 'ada@example.com', 'lovelace');
          assert.equal(res.status, 204, 'POST /session status');
          const cookie = parseSetCookie(firstCookie(res));
          assert.equal(cookie.name, 'sid');
          assert.equal(cookie.value, 'sid-1', 'the cookie carries the id from deps.newId()');
          for (const flag of ['httponly', 'secure', 'samesite=lax', 'path=/', 'max-age=3600']) assert.ok(cookie.attrs.includes(flag), 'Set-Cookie needs ' + flag);
        });
      `,
    },
    {
      name: 'a wrong password or an unknown email answers 401 and sets no cookie',
      code: SETUP + code`
        await http.serve(await mod.createApp(deps), async (client) => {
          for (const [email, password] of [['ada@example.com', 'hopper'], ['nobody@example.com', 'lovelace'], ['ada@example.com', undefined]]) {
            const res = await login(client, email, password);
            assert.equal(res.status, 401, 'POST /session for ' + email + ' / ' + password);
            assert.deepStrictEqual(res.json, { error: 'invalid_credentials' });
            assert.equal(res.headers['set-cookie'], undefined, 'a failed sign-in must not set a cookie');
          }
        });
      `,
    },
    {
      name: 'the cookie unlocks /me for its own user; no cookie or an unknown id is 401',
      code: SETUP + code`
        await http.serve(await mod.createApp(deps), async (client) => {
          await login(client, 'ada@example.com', 'lovelace');
          await login(client, 'grace@example.com', 'hopper');
          let res = await client.get('/me', { headers: { cookie: 'theme=dark; sid=sid-1; lang=en' } });
          assert.equal(res.status, 200, 'GET /me with sid-1 among other cookies');
          assert.deepStrictEqual(res.json, { id: 1, email: 'ada@example.com' });
          res = await client.get('/me', { headers: { cookie: 'sid=sid-2' } });
          assert.deepStrictEqual(res.json, { id: 2, email: 'grace@example.com' });
          res = await client.get('/me');
          assert.equal(res.status, 401, 'GET /me without a cookie');
          assert.deepStrictEqual(res.json, { error: 'signed_out' });
          res = await client.get('/me', { headers: { cookie: 'sid=sid-99' } });
          assert.equal(res.status, 401, 'GET /me with an id the server never issued');
          res = await client.get('/me', { headers: { cookie: 'xsid=sid-1' } });
          assert.equal(res.status, 401, 'only the cookie named sid counts');
        });
      `,
    },
    {
      name: 'a session ends exactly one hour later on the injected clock, and stays ended',
      code: SETUP + code`
        await http.serve(await mod.createApp(deps), async (client) => {
          await login(client, 'ada@example.com', 'lovelace');
          const me = () => client.get('/me', { headers: { cookie: 'sid=sid-1' } });
          clock.t += 3599999;
          assert.equal((await me()).status, 200, 'one millisecond before expiry the session still works');
          clock.t += 1;
          assert.equal((await me()).status, 401, 'at expiresAt the session is over');
          clock.t -= 10000;
          assert.equal((await me()).status, 401, 'an expired session is deleted, so it cannot come back');
        });
      `,
    },
    {
      name: 'signing out deletes the session and expires the cookie',
      code: SETUP + code`
        await http.serve(await mod.createApp(deps), async (client) => {
          await login(client, 'ada@example.com', 'lovelace');
          await login(client, 'grace@example.com', 'hopper');
          const out = await client.delete('/session', { headers: { cookie: 'sid=sid-1' } });
          assert.equal(out.status, 204, 'DELETE /session status');
          const cleared = parseSetCookie(firstCookie(out));
          assert.equal(cleared.name, 'sid');
          assert.equal(cleared.value, '', 'the clearing cookie has an empty value');
          for (const flag of ['httponly', 'path=/', 'max-age=0']) assert.ok(cleared.attrs.includes(flag), 'the clearing Set-Cookie needs ' + flag);
          assert.equal((await client.get('/me', { headers: { cookie: 'sid=sid-1' } })).status, 401, 'the old cookie no longer works');
          assert.equal((await client.get('/me', { headers: { cookie: 'sid=sid-2' } })).status, 200, 'other sessions are untouched');
          assert.equal((await client.delete('/session')).status, 204, 'signing out without a cookie is still 204');
        });
      `,
    },
  ],
  hints: [
    'Split the Cookie header on `;`, trim each part, and split each part at the first `=`; keep the value whose name is exactly `sid`.',
    'Set the header with `res.setHeader(\'Set-Cookie\', ...)` and finish with `res.status(204).end()`, which sends no body.',
    'Expiry: `session.expiresAt <= now()` means the session is over; delete it from the Map before you answer 401.',
  ],
  explanation:
    'The cookie carries nothing but a random id; who the user is and when the session ends live in the server\'s Map (in production, a sessions table). That is why logout can really end a session: delete the row, and the cookie the browser still holds is worthless. HttpOnly keeps page scripts (and XSS) away from the id, Secure keeps it off plain HTTP, and SameSite=Lax stops other sites\' forms from sending it on a POST. The expiry check uses the injected clock, so the test can stand exactly on the boundary.',
});

const apiClient = codeEx({
  slug: 'api-client-401',
  title: 'A fetch client that treats 401 as "signed out"',
  tier: 'core',
  skills: ['authentication', 'error-handling'],
  prompt: code`
    Export \`createApiClient({ fetch, onSignedOut })\` returning \`{ request(path, init) }\`, an **async** \`request\`:

    - Call \`fetch('/api' + path, { ...init, credentials: 'include' })\` (keep everything in \`init\`; \`init\` may be missing).
    - A 2xx response: return the parsed JSON body, or \`null\` for a 204.
    - A 401: call \`onSignedOut()\` and throw an \`Error\` whose \`status\` is 401. While the user stays signed out, later 401s still throw but must **not** call \`onSignedOut\` again; after any 2xx response, the next 401 calls it again.
    - Any other status: throw an \`Error\` whose \`status\` is that status, without calling \`onSignedOut\`.
  `,
  starter: code`
    export function createApiClient({ fetch, onSignedOut }) {
      return {
        async request(path, init) {
          // your code here
        },
      };
    }
  `,
  solution: code`
    export function createApiClient({ fetch, onSignedOut }) {
      let signedOut = false;
      return {
        async request(path, init = {}) {
          const res = await fetch('/api' + path, { ...init, credentials: 'include' });
          if (res.status === 401) {
            if (!signedOut) {
              signedOut = true;
              onSignedOut();
            }
            throw Object.assign(new Error('signed out'), { status: 401 });
          }
          if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { status: res.status });
          signedOut = false;
          return res.status === 204 ? null : res.json();
        },
      };
    }
  `,
  tests: [
    {
      name: 'prefixes /api, sends credentials and keeps the caller\'s init',
      code: code`
        assert.equal(typeof mod.createApiClient, 'function', 'export createApiClient');
        const calls = [];
        const fetch = async (url, init) => { calls.push([url, init]); return new Response('{"id":7}', { status: 201, headers: { 'content-type': 'application/json' } }); };
        const api = mod.createApiClient({ fetch, onSignedOut: () => assert.fail('onSignedOut must not run on a 2xx') });
        assert.deepStrictEqual(await api.request('/todos', { method: 'POST', body: '{"title":"x"}' }), { id: 7 });
        assert.equal(calls[0][0], '/api/todos');
        assert.deepStrictEqual(calls[0][1], { method: 'POST', body: '{"title":"x"}', credentials: 'include' });
        await api.request('/me');
        assert.deepStrictEqual(calls[1], ['/api/me', { credentials: 'include' }], 'a missing init still sends credentials');
      `,
    },
    {
      name: 'a 204 returns null',
      code: code`
        const api = mod.createApiClient({ fetch: async () => new Response(null, { status: 204 }), onSignedOut: () => {} });
        assert.equal(await api.request('/todos/3', { method: 'DELETE' }), null);
      `,
    },
    {
      name: 'a 401 throws and signs out once, until a request succeeds again',
      code: code`
        let status = 401;
        let signOuts = 0;
        const fetch = async () => (status === 200 ? new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }) : new Response('{"error":"signed_out"}', { status }));
        const api = mod.createApiClient({ fetch, onSignedOut: () => { signOuts++; } });
        await assert.rejects(api.request('/todos'), (err) => err instanceof Error && err.status === 401);
        await assert.rejects(api.request('/projects'), (err) => err.status === 401);
        assert.equal(signOuts, 1, 'parallel or repeated 401s must not sign the user out again and again');
        status = 200;
        assert.deepStrictEqual(await api.request('/todos'), []);
        status = 401;
        await assert.rejects(api.request('/todos'), (err) => err.status === 401);
        assert.equal(signOuts, 2, 'after a success, the next 401 signs out again');
      `,
    },
    {
      name: 'other errors throw with their status and do not sign out',
      code: code`
        let signOuts = 0;
        for (const status of [403, 404, 500]) {
          const api = mod.createApiClient({ fetch: async () => new Response('{}', { status }), onSignedOut: () => { signOuts++; } });
          await assert.rejects(api.request('/todos'), (err) => err instanceof Error && err.status === status);
        }
        assert.equal(signOuts, 0, 'only a 401 means signed out');
      `,
    },
  ],
  hints: [
    'Spread `init` first, then set `credentials`, so the caller cannot accidentally drop it.',
    'Keep a `signedOut` flag in the closure: set it on the first 401, clear it after any 2xx.',
    '`Object.assign(new Error(\'signed out\'), { status: 401 })` builds an Error with a status in one line.',
  ],
  explanation:
    'The browser attaches the session cookie by itself; `credentials: \'include\'` only matters when the API is on another origin, and sending it always keeps the client correct in both setups. A 401 is not a transient failure: the session is gone, so retrying cannot help, and the right move is to clear the signed-in state and show the login page. Doing that once matters in a real app, where a dashboard fires five requests at the same time and would otherwise redirect five times.',
});

export default lesson(
  'cookie-sessions',
  'Cookie Sessions End to End',
  `
## One session, from login to logout

> **Retrieve from course 9.** A session cookie is HttpOnly, Secure and SameSite=Lax or Strict, and CORS only decides which origins may *read* responses: it is not authentication and does not stop a cross-site form ([Cookies, CORS and CSRF](/lesson/http-rest/client-and-browser/cookies-cors-csrf)). The two Retrieve items check that. This lesson's new angle is the whole round trip in your own stack: the server routes, the React client, and the dev setup that makes cookies work.

The previous lesson's bearer token lives in JavaScript: the client stores it and adds an \`Authorization\` header to every call. A **cookie session** moves both jobs to the browser and the server:

1. **Login.** \`POST /session { email, password }\`. The server checks the password hash, creates a session row \`{ id: <random>, userId, expiresAt }\` and answers with
   \`Set-Cookie: sid=<id>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600\`.
2. **Every later request.** The browser attaches \`Cookie: sid=<id>\` to same-origin requests by itself. Auth middleware looks the id up; a live session sets \`req.user\`, anything else is a **401**.
3. **The client.** On a 401 the React app does not retry: the session is gone. It clears its signed-in state and shows the login page, once.
4. **Logout.** \`DELETE /session\` deletes the row and answers with the same cookie, empty, and \`Max-Age=0\`, so the browser drops it.

### Worked example: reading the session

~~~js
function readSid(cookieHeader) {
  for (const part of String(cookieHeader ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === 'sid') return rest.join('=');
  }
  return null;
}

function requireSession(sessions, now) {
  return (req, res, next) => {
    const sid = readSid(req.headers.cookie);
    const session = sid ? sessions.get(sid) : undefined;
    if (!session || session.expiresAt <= now()) return res.status(401).json({ error: 'signed_out' });
    req.user = { id: session.userId };
    next();
  };
}
~~~

Read it from the top. The \`Cookie\` header holds only \`name=value\` pairs (\`theme=dark; sid=abc\`): the browser never sends the attributes back, so the server cannot ask "was this HttpOnly?". The value is a random id, not data: who the user is lives in the server's store, which is why logout can really end the session, and why a stolen id stops working the moment the row is deleted. The expiry check uses an injected clock, as every time rule in this course does.

### Bearer token or cookie?

| | Bearer token (previous lesson) | Cookie session |
|---|---|---|
| Where the secret lives | JavaScript memory or storage, readable by any script on the page | An HttpOnly cookie, invisible to scripts |
| Who attaches it | Your fetch code, on every call | The browser, on same-origin requests |
| Logout | Forget the token (it stays valid until it expires, unless the server tracks it) | Delete the session row: the cookie is dead at once |
| Main risk | XSS can read and exfiltrate it | CSRF: another site's form can make the browser send it, so use SameSite and check \`Origin\` on writes |

Mobile apps and service-to-service calls use bearer tokens; a browser app talking to its own API is usually better off with a cookie session.

### Development: proxy instead of CORS

In development Vite serves the app on \`http://localhost:5173\` and Express listens on \`http://localhost:3000\`. Those are **different origins**, so \`fetch('http://localhost:3000/me')\` is a cross-origin request: it sends no cookies unless you add \`credentials: 'include'\`, the API must answer with the exact origin and \`Access-Control-Allow-Credentials: true\`, and \`Access-Control-Allow-Origin: *\` is refused for credentialed requests.

The simpler setup is a **dev proxy**: \`server: { proxy: { '/api': 'http://localhost:3000' } }\` in \`vite.config.js\`, and the client calls \`/api/me\`. The browser now sees one origin, cookies just work, and there is no CORS to configure. In production you do the same thing by serving the app and the API from one origin (a reverse proxy routes \`/api\`). Only when the two really live on different origins do you configure CORS with credentials, for that one origin.

### Common mistakes

- Putting the user id, role or anything trusted *in* the cookie value. The client controls the cookie; it must hold an unguessable id that the server looks up.
- Leaving out \`HttpOnly\`, so any injected script can read \`document.cookie\` and steal the session.
- Retrying a 401, or redirecting to the login page once per failed request: sign out once and stop.
- Logging out by deleting only the cookie on the client: the session row still works for anyone who copied the id.
- Fixing a cross-origin dev setup with \`Access-Control-Allow-Origin: *\`. With credentials the browser rejects it; use the proxy.

### Build it for real

task-api signs users in with server-side sessions, rotates the session on every sign-in and scopes every row by owner in ${API('auth', 'Sign-in, sessions and ownership')}; its React client signs in against it in ${WEB('auth', 'Sign-in against task-api')}. Those steps use a bearer header so the checks can run without a browser; this lesson's cookie version is the same server state with the browser carrying the id.
`,
  [
    retrieve('http-rest/client-and-browser/session-cookie-flags', quiz({
      slug: 'retrieve-httponly',
      title: 'The flag that hides the cookie',
      prompt: 'An attacker manages to run a script on your page. Which cookie attribute stops that script from reading the session id through `document.cookie`?',
      options: ['`HttpOnly`', '`Secure`', '`SameSite=Lax`', '`Path=/`'],
      answer: 0,
      skills: ['authentication'],
      explanation:
        '`HttpOnly` hides the cookie from page scripts entirely; the browser still sends it with requests. `Secure` only keeps it off plain HTTP, `SameSite` controls cross-site sending (the CSRF defence), and `Path` limits which URLs receive it. Course 9 owns these flags; here they are the reason a cookie session survives an XSS bug better than a token in localStorage.',
    })),
    retrieve('http-rest/client-and-browser/cors-is-not-auth', quiz({
      slug: 'retrieve-cors-not-auth',
      title: 'What CORS does not stop',
      prompt: 'Your API allows CORS only for `https://app.example.com`. A page on `https://evil.example` submits a hidden form that POSTs to `/transfer`, and the browser has your session cookie. What did CORS do about it?',
      options: [
        'Nothing that protects the write: the form POST arrives with the cookie',
        'It blocked the request before it reached the server, since that origin is not listed',
        'It stripped the cookie, because cross-origin requests never carry any cookies',
        'It made the API answer 403, because the framework enforces the CORS list',
      ],
      answer: 0,
      skills: ['authentication'],
      explanation:
        'CORS decides whether a page may *read* a response with JavaScript. A plain form POST is sent anyway, cookie included, and the write happens. That is CSRF, and it is stopped by `SameSite=Lax` (the cookie is not sent on a cross-site POST) and by checking the `Origin` header on writes, not by CORS.',
    })),
    quiz({
      slug: 'quiz-session-in-the-app',
      title: 'What the app does with the cookie',
      tier: 'core',
      prompt: 'After login the server answered `Set-Cookie: sid=…; HttpOnly; Secure; SameSite=Lax`, and the React app calls its own API on the same origin. What must the app do so later requests are authenticated?',
      options: [
        'Nothing: the browser attaches the cookie itself, and page scripts cannot read it',
        'Read `document.cookie` after login and copy the sid into an Authorization header',
        'Store the sid in localStorage so it survives a reload, and send it as `?sid=`',
        'Ask for the sid again in the login response body and keep it in React state',
      ],
      answer: 0,
      skills: ['authentication'],
      explanation:
        'With a cookie session the browser does the attaching: every same-origin request carries `Cookie: sid=…`. HttpOnly means `document.cookie` cannot even see it, which is the point. Copying the id into JavaScript (storage, state, a header or the URL) would throw away the protection the cookie gives you.',
    }),
    outputEx({
      slug: 'output-cookie-header',
      tier: 'extra',
      code: code`
        const setCookie = 'sid=abc123; HttpOnly; Secure; SameSite=Lax; Path=/';
        const cookieHeader = 'theme=dark; sid=abc123; lang=en';
        const pairs = cookieHeader.split('; ').map((p) => p.split('='));
        console.log(pairs.length);
        console.log(pairs.find(([name]) => name === 'sid')[1]);
        console.log(cookieHeader.includes('HttpOnly'), setCookie.includes('HttpOnly'));
      `,
      skills: ['authentication'],
      explanation:
        'The request header holds three `name=value` pairs, so there are 3 pairs and the sid is `abc123`. The attributes (`HttpOnly`, `Secure`, `SameSite`, `Path`) travel only in the response\'s `Set-Cookie`; the browser keeps them and never sends them back, so the last line prints `false true`. A server therefore cannot check a cookie\'s flags on the way in: it sets them correctly on the way out.',
    }),
    sessionRoutes,
    apiClient,
    quiz({
      slug: 'quiz-dev-proxy',
      title: 'Cookies in local development',
      tier: 'core',
      prompt: 'In development the app runs on `http://localhost:5173` (Vite) and Express on `http://localhost:3000`. Sign-in answers 204 with a Set-Cookie, but the next `fetch(\'http://localhost:3000/me\')` gets 401. What is the simplest fix for local development?',
      options: [
        'Proxy `/api` to port 3000 in the Vite config and call `/api/me` from the app',
        'Add `Access-Control-Allow-Origin: *` to every API response so the cookie is accepted',
        'Drop `HttpOnly` from the cookie so the app can read it and attach it to each call',
        'Use `127.0.0.1` for the API and `localhost` for the app, so they count as one site',
      ],
      answer: 0,
      skills: ['authentication', 'http-semantics'],
      explanation:
        'Different ports are different origins, so the fetch is cross-origin: without `credentials: \'include\'` it neither stores the cookie nor sends it. A Vite proxy makes the browser see one origin, and the cookie works with no CORS at all. `*` is refused for credentialed requests, dropping HttpOnly gives the session to every script, and mixing hostnames makes the setup more cross-site, not less.',
    }),
    quiz({
      slug: 'quiz-cors-credentials',
      title: 'Cookies across two origins',
      tier: 'extra',
      prompt: 'In production the app is served from `https://app.example.com` and the API from `https://api.example.com`. Which setup lets the session cookie travel on API calls?',
      options: [
        'fetch with `credentials: "include"`; the API allows exactly that origin, with credentials',
        '`Access-Control-Allow-Origin: *` with `Allow-Credentials: true`, so any front end works',
        'Nothing extra: cookies always go to every subdomain, from any page and any fetch call',
        '`SameSite=None` on its own: it makes the browser send the cookie without any CORS',
      ],
      answer: 0,
      skills: ['authentication', 'http-semantics'],
      explanation:
        'A credentialed cross-origin call needs both halves: the client opts in with `credentials: "include"`, and the API answers with that exact origin in `Access-Control-Allow-Origin` plus `Access-Control-Allow-Credentials: true`. The wildcard is rejected with credentials. Serving both from one origin behind a reverse proxy avoids the whole question, which is why it is the default recommendation.',
    }),
    writtenEx({
      slug: 'explain-cookie-session',
      title: 'Explain it: a cookie session, login to logout',
      tier: 'core',
      difficulty: 2,
      prompt: 'In 2–3 sentences, explain what the server and the browser each do from login to logout in a cookie session, and why the client treats a 401 as "signed out" instead of retrying.',
      solution: 'Login checks the password, stores a random session id with its user and expiry on the server, and sends the id in an HttpOnly, Secure, SameSite cookie that the browser attaches by itself. A 401 means that session is gone, so the client signs the user out once instead of retrying; logout deletes the row and expires the cookie.',
      rubric: [
        { id: 'server-state', label: 'Says the cookie holds only a random id while the user and expiry live in the server\'s session store.' },
        { id: 'flags', label: 'Names HttpOnly (scripts cannot read it) and Secure or SameSite.' },
        { id: 'why-401', label: 'Explains why: a 401 means the session ended, so a retry cannot help; the client signs out once, and logout deletes the server session.' },
      ],
      hints: ['Follow the session id: who creates it, who stores it, who sends it, and who can end it?'],
      skills: ['authentication'],
      explanation: 'Explaining a mechanism in your own words is the check that you can use it, not just recognise it. Compare your answer with the model and tick only the points you actually made.',
    }),
  ],
);
