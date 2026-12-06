import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { AuthChallenge, AuthSession, User } from '@player-radar/shared';
import { HttpError } from './errors';
import type { Mailer } from './mailer';
import type { Storage, StoredUser } from './storage';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, keylen: number) => Promise<Buffer>;

const CODE_TTL_MS = 10 * 60_000;
const MAX_CODE_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 30_000;
const SESSION_TTL_MS = 60 * 24 * 60 * 60_000; // 60 days, extended on use
const MIN_PASSWORD = 8;

interface Challenge {
  id: string;
  purpose: AuthChallenge['purpose'];
  email: string;
  codeHash: string;
  expires: number;
  attempts: number;
  sentAt: number;
  /** For sign-up the account is only created once the code is confirmed. */
  pending?: { name: string; passwordHash: string };
  /** For login/reset: the existing user. */
  userId?: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: User;
  }
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [, salt, key] = stored.split('$');
  if (!salt || !key) return false;
  const expected = Buffer.from(key, 'base64');
  const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length);
  return timingSafeEqual(actual, expected);
}

function safeEqualHex(a: string, b: string) {
  const ab = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return email;
  return `${local.slice(0, 1)}${'•'.repeat(Math.max(2, Math.min(local.length - 1, 5)))}@${domain}`;
}

const normalizeEmail = (e: unknown) => String(e ?? '').trim().toLowerCase();
const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;
const publicUser = ({ id, email, name, createdAt }: StoredUser): User => ({ id, email, name, createdAt });

/** Very small fixed-window rate limiter, keyed by IP + action. */
class RateLimiter {
  private hits = new Map<string, { count: number; reset: number }>();
  constructor(
    private limit: number,
    private windowMs: number,
  ) {}
  check(key: string) {
    const now = Date.now();
    const h = this.hits.get(key);
    if (!h || h.reset < now) {
      this.hits.set(key, { count: 1, reset: now + this.windowMs });
      return;
    }
    if (++h.count > this.limit) throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.');
  }
}

export interface Auth {
  router: Router;
  requireUser: (req: Request, res: Response, next: NextFunction) => Promise<void>;
  optionalUser: (req: Request, res: Response, next: NextFunction) => Promise<void>;
}

/**
 * An App Review account: sign-in and sign-up codes for this one email are a fixed code from the
 * server's environment (REVIEW_EMAIL / REVIEW_CODE) and are never emailed, so Apple's reviewers
 * can sign in without an inbox. The password is still checked; password resets still email a code.
 */
export interface ReviewAccount {
  email: string;
  code: string;
}

export function reviewAccountFromEnv(env = process.env): ReviewAccount | undefined {
  const email = normalizeEmail(env.REVIEW_EMAIL);
  const code = String(env.REVIEW_CODE ?? '').trim();
  if (!email && !code) return undefined;
  if (!isEmail(email) || !/^\d{6}$/.test(code)) {
    console.warn('REVIEW_EMAIL / REVIEW_CODE ignored: need an email and a 6-digit code.');
    return undefined;
  }
  return { email, code };
}

export function createAuth({ users, sessions }: Storage, mailer: Mailer, review?: ReviewAccount): Auth {
  const challenges = new Map<string, Challenge>();
  const limiter = new RateLimiter(20, 15 * 60_000);

  const findUserByEmail = (email: string) => users.findByEmail(email);

  async function issueChallenge(c: Omit<Challenge, 'id' | 'codeHash' | 'expires' | 'attempts' | 'sentAt'>): Promise<AuthChallenge> {
    // Drop expired challenges so the map can't grow forever.
    const now = Date.now();
    for (const [id, ch] of challenges) if (ch.expires < now) challenges.delete(id);

    const isReview = review !== undefined && c.email === review.email && c.purpose !== 'reset';
    const code = isReview ? review.code : String(randomInt(0, 1_000_000)).padStart(6, '0');
    const challenge: Challenge = { ...c, id: randomUUID(), codeHash: sha256(code), expires: now + CODE_TTL_MS, attempts: 0, sentAt: now };
    challenges.set(challenge.id, challenge);
    if (isReview) return toPublic(challenge);
    try {
      await mailer.sendCode(c.email, code, c.purpose);
    } catch (err) {
      challenges.delete(challenge.id);
      console.error('Failed to send email:', err);
      throw new HttpError(502, "We couldn't send the email with your code. Check the server's SMTP settings.");
    }
    return toPublic(challenge);
  }

  const toPublic = (c: Challenge): AuthChallenge => ({
    challengeId: c.id,
    sentTo: maskEmail(c.email),
    expiresAt: new Date(c.expires).toISOString(),
    purpose: c.purpose,
  });

  /** Returns a fake-but-plausible challenge so callers can't probe which emails have accounts. */
  const decoy = (email: string, purpose: AuthChallenge['purpose']): AuthChallenge => ({
    challengeId: randomUUID(),
    sentTo: maskEmail(email),
    expiresAt: new Date(Date.now() + CODE_TTL_MS).toISOString(),
    purpose,
  });

  function consumeCode(challengeId: unknown, code: unknown): Challenge {
    const c = challenges.get(String(challengeId ?? ''));
    if (!c || c.expires < Date.now()) throw new HttpError(400, 'That code has expired. Request a new one.');
    if (c.attempts >= MAX_CODE_ATTEMPTS) {
      challenges.delete(c.id);
      throw new HttpError(400, 'Too many wrong codes. Start again to get a new one.');
    }
    c.attempts++;
    const clean = String(code ?? '').replace(/\D/g, '');
    if (clean.length !== 6 || !safeEqualHex(sha256(clean), c.codeHash)) {
      const left = MAX_CODE_ATTEMPTS - c.attempts;
      throw new HttpError(400, left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Incorrect code.');
    }
    challenges.delete(c.id);
    return c;
  }

  async function createSession(user: StoredUser): Promise<AuthSession> {
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();
    await sessions.create({ tokenHash: sha256(token), userId: user.id, createdAt: new Date(now).toISOString(), expiresAt: new Date(now + SESSION_TTL_MS).toISOString() });
    return { token, user: publicUser(user) };
  }

  function validatePassword(password: unknown): string {
    const pw = String(password ?? '');
    if (pw.length < MIN_PASSWORD) throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters.`);
    if (pw.length > 200) throw new HttpError(400, 'Password is too long.');
    return pw;
  }

  const router = Router();

  router.post('/signup', async (req, res) => {
    limiter.check(`signup:${req.ip}`);
    const email = normalizeEmail(req.body?.email);
    const name = String(req.body?.name ?? '').trim().slice(0, 80);
    if (!name) throw new HttpError(400, 'Please enter your name.');
    if (!isEmail(email)) throw new HttpError(400, 'Please enter a valid email address.');
    const password = validatePassword(req.body?.password);
    if (await findUserByEmail(email)) throw new HttpError(409, 'An account with that email already exists. Sign in instead.');
    res.json(await issueChallenge({ purpose: 'signup', email, pending: { name, passwordHash: await hashPassword(password) } }));
  });

  router.post('/login', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    limiter.check(`login:${req.ip}`);
    limiter.check(`login:${email}`);
    const user = await findUserByEmail(email);
    const ok = user ? await verifyPassword(String(req.body?.password ?? ''), user.passwordHash) : false;
    if (!user || !ok) throw new HttpError(401, 'Incorrect email or password.');
    res.json(await issueChallenge({ purpose: 'login', email, userId: user.id }));
  });

  router.post('/forgot', async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    limiter.check(`forgot:${req.ip}`);
    if (!isEmail(email)) throw new HttpError(400, 'Please enter a valid email address.');
    const user = await findUserByEmail(email);
    res.json(user ? await issueChallenge({ purpose: 'reset', email, userId: user.id }) : decoy(email, 'reset'));
  });

  router.post('/resend', async (req, res) => {
    limiter.check(`resend:${req.ip}`);
    const old = challenges.get(String(req.body?.challengeId ?? ''));
    if (!old || old.expires < Date.now()) throw new HttpError(400, 'That code has expired. Start again.');
    if (Date.now() - old.sentAt < RESEND_COOLDOWN_MS) throw new HttpError(429, 'Please wait a few seconds before requesting another code.');
    challenges.delete(old.id);
    res.json(await issueChallenge({ purpose: old.purpose, email: old.email, pending: old.pending, userId: old.userId }));
  });

  router.post('/verify', async (req, res) => {
    limiter.check(`verify:${req.ip}`);
    const c = challenges.get(String(req.body?.challengeId ?? ''));
    if (c?.purpose === 'reset') throw new HttpError(400, 'Use the reset form to choose a new password.');
    const challenge = consumeCode(req.body?.challengeId, req.body?.code);
    let user: StoredUser | undefined;
    if (challenge.purpose === 'signup') {
      user = { id: randomUUID().replace(/-/g, ''), email: challenge.email, name: challenge.pending!.name, passwordHash: challenge.pending!.passwordHash, createdAt: new Date().toISOString() };
      if (!(await users.create(user))) throw new HttpError(409, 'An account with that email already exists.');
    } else {
      user = await users.findById(challenge.userId!);
    }
    if (!user) throw new HttpError(400, 'Account not found.');
    res.json(await createSession(user));
  });

  router.post('/reset', async (req, res) => {
    limiter.check(`reset:${req.ip}`);
    const password = validatePassword(req.body?.password);
    const c = challenges.get(String(req.body?.challengeId ?? ''));
    if (c && c.purpose !== 'reset') throw new HttpError(400, 'Invalid reset request.');
    const challenge = consumeCode(req.body?.challengeId, req.body?.code);
    const user = await users.update(challenge.userId!, { passwordHash: await hashPassword(password) });
    if (!user) throw new HttpError(400, 'Account not found.');
    // A password reset signs out every other device.
    await sessions.deleteForUser(user.id);
    res.json(await createSession(user));
  });

  async function requireUser(req: Request, _res: Response, next: NextFunction) {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return next(new HttpError(401, 'Please sign in.'));
    const tokenHash = sha256(token);
    const now = Date.now();
    const session = await sessions.find(tokenHash);
    const user = session && (await users.findById(session.userId));
    if (!session || !user) return next(new HttpError(401, 'Your session has expired. Please sign in again.'));
    // Sliding expiry: extend at most once a day to avoid constant writes.
    if (new Date(session.expiresAt).getTime() - now < SESSION_TTL_MS - 24 * 60 * 60_000) {
      await sessions.extend(tokenHash, new Date(now + SESSION_TTL_MS).toISOString());
    }
    req.user = publicUser(user);
    next();
  }

  /** Like requireUser, but a missing or expired token just leaves req.user unset. */
  async function optionalUser(req: Request, res: Response, next: NextFunction) {
    if (!req.headers.authorization?.startsWith('Bearer ')) return next();
    await requireUser(req, res, (err?: unknown) => (err instanceof HttpError && err.status === 401 ? next() : next(err)));
  }

  router.get('/me', requireUser, (req, res) => {
    res.json(req.user);
  });

  router.patch('/me', requireUser, async (req, res) => {
    const name = String(req.body?.name ?? '').trim().slice(0, 80);
    if (!name) throw new HttpError(400, 'Name cannot be empty.');
    const user = await users.update(req.user!.id, { name });
    if (!user) throw new HttpError(401, 'Please sign in.');
    res.json(publicUser(user));
  });

  // Permanently deletes the signed-in account, its sessions and tracked players. Needs the password.
  router.delete('/me', requireUser, async (req, res) => {
    limiter.check(`delete:${req.ip}`);
    const user = await users.findById(req.user!.id);
    if (!user) throw new HttpError(401, 'Please sign in.');
    const ok = await verifyPassword(String(req.body?.password ?? ''), user.passwordHash);
    if (!ok) throw new HttpError(400, 'Incorrect password.');
    await users.delete(user.id);
    // Also ask the browser to drop this site's storage and cache (the client wipes it too).
    res.set('Clear-Site-Data', '"cache", "storage"');
    res.json({ ok: true });
  });

  router.post('/logout', requireUser, async (req, res) => {
    const tokenHash = sha256((req.headers.authorization ?? '').slice(7));
    await sessions.delete(tokenHash);
    res.json({ ok: true });
  });

  return { router, requireUser, optionalUser };
}
