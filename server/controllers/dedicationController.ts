import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response } from 'express';
import { getSessionSecret, verifyPassword } from '../models/databaseModel.ts';
import { checkRateLimit, clientIp, parseCookies, setAppCookie } from '../middleware/authMiddleware.ts';

// Exact bcrypt hash preserved from legacy dedication.php
const SECRET_HASH = '$2y$10$sYaIeK0pIwD.DpVt3m0mYO6ccMpCxK8Unp7B7yl2MCljFbAyyFCQq';
const DEDICATION_COOKIE = 'glar_dedication';

function dedicationPayload() {
  return {
    ok: true,
    intro: 'Plateforme dédiée avec toute mon affection à',
    nom: 'Skinny Awa',
    photo: '/api/dedication/photo',
  };
}

async function signUnlockFlag(): Promise<string> {
  const secret = await getSessionSecret();
  const payload = `unlocked.${Date.now()}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

async function isDedicationUnlocked(req: Request): Promise<boolean> {
  const cookies = parseCookies(req);
  const raw = cookies[DEDICATION_COOKIE];
  if (!raw) return false;
  const parts = raw.split('.');
  if (parts.length !== 3) return false;
  const [prefix, ts, sig] = parts;
  if (prefix !== 'unlocked' || !ts) return false;
  const secret = await getSessionSecret();
  const expected = crypto.createHmac('sha256', secret).update(`${prefix}.${ts}`).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function status(req: Request, res: Response): Promise<void> {
  const unlocked = await isDedicationUnlocked(req);
  res.json(unlocked ? dedicationPayload() : { ok: false });
}

export async function unlock(req: Request, res: Response): Promise<void> {
  const ip = clientIp(req);
  if (!checkRateLimit(`dedication:${ip}`, 15, 5 * 60 * 1000)) {
    res.status(429).json({ ok: false, error: 'Trop de tentatives.' });
    return;
  }
  const secretInput = String(req.body?.secret || '').trim();
  if (!verifyPassword(secretInput, SECRET_HASH)) {
    res.status(403).json({ ok: false });
    return;
  }
  const cookieVal = await signUnlockFlag();
  setAppCookie(req, res, DEDICATION_COOKIE, cookieVal, 24 * 60 * 60);
  res.json(dedicationPayload());
}

export async function lock(req: Request, res: Response): Promise<void> {
  setAppCookie(req, res, DEDICATION_COOKIE, '', 0);
  res.json({ ok: false });
}

export async function servePhoto(req: Request, res: Response): Promise<void> {
  const unlocked = await isDedicationUnlocked(req);
  if (!unlocked) {
    res.status(403).end('Dédicace verrouillée.');
    return;
  }
  const photoPath = path.resolve(process.cwd(), 'public/assets/aistudio/AW_fd67255d.png');
  if (!fs.existsSync(photoPath)) {
    res.status(404).end();
    return;
  }
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(photoPath);
}
