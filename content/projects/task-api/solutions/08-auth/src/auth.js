import { Router } from 'express';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { ApiError, validationFailed } from './errors.js';

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

// scrypt is slow on purpose, and the random salt makes equal passwords hash differently.
function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
}

function passwordMatches(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(password, salt, 32));
}

// Only a hash of the session token is stored, so a leaked database does not hand out working sessions.
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

/** The token of an `Authorization: Bearer <token>` header, or null. */
const bearerOf = (req) => /^Bearer (.+)$/.exec(req.get('authorization') ?? '')?.[1] ?? null;

const emailOf = (body) => (typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '');

export function authRouter({ db, now }) {
  const router = Router();

  router.post('/users', (req, res) => {
    const email = emailOf(req.body);
    const password = req.body?.password;
    const problems = [];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push({ field: 'email', message: 'Enter a valid email address.' });
    if (typeof password !== 'string' || password.length < 8) problems.push({ field: 'password', message: 'Password must be at least 8 characters.' });
    if (problems.length) throw validationFailed(problems);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      throw new ApiError(409, 'email_taken', 'An account with this email already exists.');
    }
    const result = db.prepare('INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)').run(email, hashPassword(password), now());
    res.status(201).json({ id: Number(result.lastInsertRowid), email });
  });

  router.post('/sessions', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const user = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(emailOf(req.body));
    // One answer for "no such account" and "wrong password", so the API does not reveal who has an account.
    if (!user || !passwordMatches(password, user.password_hash)) {
      throw new ApiError(401, 'invalid_credentials', 'Email or password is incorrect.');
    }
    // Rotation: signing in never upgrades a token the client already holds. If the request carries one,
    // that session ends here, so a token someone planted or saw before the sign-in is useless after it.
    const presented = bearerOf(req);
    if (presented) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(presented));
    const token = randomBytes(32).toString('base64url');
    const expiresAt = now() + SESSION_MS;
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(hashToken(token), user.id, expiresAt);
    res.status(201).json({ token, expiresAt });
  });

  router.delete('/sessions/current', requireAuth({ db, now }), (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.tokenHash);
    res.status(204).end();
  });

  return router;
}

/** Middleware: lets the request through with req.user set, or answers 401. */
export function requireAuth({ db, now }) {
  return (req, res, next) => {
    const token = bearerOf(req);
    const tokenHash = token ? hashToken(token) : null;
    const session = tokenHash ? db.prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?').get(tokenHash) : null;
    if (!session || session.expires_at <= now()) {
      throw new ApiError(401, 'unauthorized', 'Sign in and send your token in the Authorization header.');
    }
    req.user = { id: session.user_id };
    req.tokenHash = tokenHash;
    next();
  };
}
