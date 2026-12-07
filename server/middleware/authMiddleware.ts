import type { Request, Response } from 'express';
import {
  DbUser,
  ensureDefaultPortailForUser,
  getSessionSecret,
  passwordVersion,
  queryOne,
  verifySessionToken,
} from '../models/databaseModel.ts';
import type { DbPortail } from '../models/databaseModel.ts';

export const SESSION_COOKIE_NAME = 'glar_sid';

export interface AuthContext {
  user: DbUser;
}

export function clientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  return req.ip || '0.0.0.0';
}

export function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export function isHttpsReq(req: Request): boolean {
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
}

const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (rateBuckets.get(key) || []).filter((ts) => ts > cutoff);
  if (recent.length >= maxRequests) {
    rateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  if (rateBuckets.size > 500) {
    for (const [k, list] of rateBuckets.entries()) {
      if (list.every((ts) => ts <= cutoff)) rateBuckets.delete(k);
    }
  }
  return true;
}

export function setAppCookie(req: Request, res: Response, name: string, value: string, maxAgeSec: number): void {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly'];
  if (isHttpsReq(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  if (maxAgeSec <= 0) {
    parts.push('Max-Age=0', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  } else {
    parts.push(`Max-Age=${maxAgeSec}`);
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function extractRequestToken(req: Request): string {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req);
  return cookies[SESSION_COOKIE_NAME] || '';
}

export async function resolveSessionUser(req: Request): Promise<DbUser | null> {
  const token = extractRequestToken(req);
  if (!token) return null;
  const secret = await getSessionSecret();
  const tok = verifySessionToken(token, secret);
  if (!tok) return null;
  const user = await queryOne<DbUser>('SELECT * FROM users WHERE id = ?', [tok.uid]);
  if (!user) return null;
  if (Number(user.is_active) !== 1) return null;
  if (Number(user.email_verified) !== 1) return null;
  if (user.min_session_ts && tok.t0 < Number(user.min_session_ts)) return null;
  if (passwordVersion(user.password) !== tok.pwv) return null;
  return user;
}

export async function requireAuth(req: Request, res: Response): Promise<AuthContext | null> {
  const user = await resolveSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Connexion requise.' });
    return null;
  }
  return { user };
}

export async function requireAdmin(req: Request, res: Response): Promise<AuthContext | null> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return null;
  if (ctx.user.role !== 'admin') {
    res.status(403).json({ error: 'Accès réservé à l’administrateur.' });
    return null;
  }
  return ctx;
}

export async function resolveActivePortail(
  req: Request,
  res: Response,
  userId: number
): Promise<DbPortail | null> {
  const rawId =
    req.headers['x-portail-id'] ??
    req.query?.portail_id ??
    (req.body && typeof req.body === 'object' ? (req.body as { portail_id?: unknown }).portail_id : undefined);

  if (rawId !== undefined && rawId !== null && String(rawId).trim() !== '') {
    const requestedId = Number(rawId);
    if (!Number.isInteger(requestedId) || requestedId <= 0) {
      res.status(400).json({ error: 'Identifiant de portail invalide.' });
      return null;
    }
    const owned = await queryOne<DbPortail>('SELECT * FROM portails WHERE id = ? AND user_id = ?', [
      requestedId,
      userId,
    ]);
    if (!owned) {
      res.status(403).json({ error: 'Accès refusé à ce portail.' });
      return null;
    }
    return owned;
  }

  return ensureDefaultPortailForUser(userId);
}
