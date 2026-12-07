import type { Request, Response } from 'express';
import { DbVideo, execute, queryAll, queryOne } from '../models/databaseModel.ts';
import { requireAuth, resolveActivePortail } from '../middleware/authMiddleware.ts';

function extractYoutubeId(input: string): string | null {
  const s = input.trim();
  if (!s || s.length > 300) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`;
  let u: URL;
  try {
    u = new URL(candidate);
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(u.protocol)) return null;
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  if (!['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'youtu.be'].includes(host)) {
    return null;
  }
  let id: string | null = null;
  if (host === 'youtu.be') {
    id = u.pathname.replace(/^\/+/, '').split('/')[0] || null;
  } else {
    const m = u.pathname.match(/^\/(embed|shorts|live|v)\/([^/?]+)/);
    if (m) id = m[2];
    else if (u.pathname.replace(/\/+$/, '') === '/watch') id = u.searchParams.get('v');
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

function cleanTitle(t: string): string {
  return t
    .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

async function fetchYoutubeOembedTitle(id: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3000);
  try {
    const resp = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'GLAR-Portail' },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { title?: unknown };
    if (typeof data?.title !== 'string') return null;
    const title = cleanTitle(data.title);
    return title || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function listMotivationVideos(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const videos = await queryAll<DbVideo>(
    'SELECT id, user_id, portail_id, matiere_id, titre, youtube_id, created_at FROM videos WHERE user_id = ? AND portail_id = ? AND matiere_id IS NULL ORDER BY id DESC',
    [ctx.user.id, portail.id]
  );
  res.json({ videos });
}

export async function addVideo(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const rawMatiereId = req.body?.matiere_id;
  const matiereId = rawMatiereId === null || rawMatiereId === undefined || rawMatiereId === '' ? null : Number(rawMatiereId);

  let effectivePortailId = Number(portail.id);

  if (matiereId !== null) {
    const owned = await queryOne<{ id: number; portail_id: number }>(
      'SELECT m.id, u.portail_id FROM matieres m JOIN ues u ON m.ue_id = u.id WHERE m.id = ? AND u.user_id = ?',
      [matiereId, ctx.user.id]
    );
    if (!owned) {
      res.status(404).json({ error: 'Matière introuvable.' });
      return;
    }
    effectivePortailId = Number(owned.portail_id || portail.id);
  }

  const ytId = extractYoutubeId(String(req.body?.video_url || ''));
  if (!ytId) {
    res.status(400).json({
      error: "Ce lien ne ressemble pas à une vidéo YouTube. Copiez l'adresse de la vidéo (youtube.com/watch… ou youtu.be/…).",
    });
    return;
  }

  const duplicate =
    matiereId === null
      ? await queryOne<{ id: number }>(
          'SELECT id FROM videos WHERE user_id = ? AND portail_id = ? AND matiere_id IS NULL AND youtube_id = ?',
          [ctx.user.id, effectivePortailId, ytId]
        )
      : await queryOne<{ id: number }>(
          'SELECT id FROM videos WHERE user_id = ? AND matiere_id = ? AND youtube_id = ?',
          [ctx.user.id, matiereId, ytId]
        );
  if (duplicate) {
    res.status(409).json({ error: 'Cette vidéo est déjà dans la liste.' });
    return;
  }

  let titre = cleanTitle(String(req.body?.video_titre || ''));
  if (!titre) {
    titre = (await fetchYoutubeOembedTitle(ytId)) || 'Vidéo YouTube';
  }

  await execute('INSERT INTO videos (user_id, portail_id, matiere_id, titre, youtube_id) VALUES (?, ?, ?, ?, ?)', [
    ctx.user.id,
    effectivePortailId,
    matiereId,
    titre,
    ytId,
  ]);
  res.json({ ok: true, message: 'Vidéo ajoutée.' });
}

export async function renameVideo(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const videoId = Number(req.params.id || 0);
  const titre = cleanTitle(String(req.body?.video_titre || ''));
  if (!titre) {
    res.status(400).json({ error: 'Le titre ne peut pas être vide.' });
    return;
  }
  await execute('UPDATE videos SET titre = ? WHERE id = ? AND user_id = ?', [titre, videoId, ctx.user.id]);
  res.json({ ok: true, message: 'Titre modifié.' });
}

export async function deleteVideo(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const videoId = Number(req.params.id || 0);
  await execute('DELETE FROM videos WHERE id = ? AND user_id = ?', [videoId, ctx.user.id]);
  res.json({ ok: true, message: 'Vidéo supprimée.' });
}
