import type { Request, Response } from 'express';
import {
  DbPortail,
  ensureDefaultPortailForUser,
  execute,
  listPortailsForUser,
  PortailTheme,
  queryOne,
  seedGlarStarterForUser,
} from '../models/databaseModel.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';

const ALLOWED_THEMES: PortailTheme[] = ['emerald', 'cobalt', 'amber', 'burgundy'];
const MAX_PORTAILS_PER_USER = 20;

function sanitizePortail(p: DbPortail) {
  return {
    id: Number(p.id),
    user_id: Number(p.user_id),
    nom: p.nom,
    sous_titre: p.sous_titre || '',
    code_badge: p.code_badge || 'PT',
    theme_couleur: (ALLOWED_THEMES.includes(p.theme_couleur) ? p.theme_couleur : 'emerald') as PortailTheme,
    is_default: Number(p.is_default) === 1,
    created_at: p.created_at,
  };
}

function cleanBadge(raw: unknown, fallbackNom: string): string {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
  if (cleaned) return cleaned;
  const initials = fallbackNom
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3);
  return initials || 'PT';
}

export async function listPortails(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;

  const list = await listPortailsForUser(ctx.user.id);
  res.json({ portails: list.map(sanitizePortail) });
}

export async function createPortail(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;

  await ensureDefaultPortailForUser(ctx.user.id);
  const existingCount = await queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM portails WHERE user_id = ?', [
    ctx.user.id,
  ]);
  if (Number(existingCount?.c || 0) >= MAX_PORTAILS_PER_USER) {
    res.status(400).json({ error: `Vous avez atteint la limite de ${MAX_PORTAILS_PER_USER} portails.` });
    return;
  }

  const nom = String(req.body?.nom || '').trim().slice(0, 120);
  const sousTitre = String(req.body?.sous_titre || '').trim().slice(0, 180);
  const codeBadge = cleanBadge(req.body?.code_badge, nom);
  const themeRaw = String(req.body?.theme_couleur || 'cobalt') as PortailTheme;
  const themeCouleur: PortailTheme = ALLOWED_THEMES.includes(themeRaw) ? themeRaw : 'cobalt';
  const seedStarter = req.body?.seedStarter === true;

  if (nom.length < 2) {
    res.status(400).json({ error: 'Donnez un nom à votre portail (2 caractères minimum).' });
    return;
  }

  const duplicate = await queryOne<{ id: number }>(
    'SELECT id FROM portails WHERE user_id = ? AND LOWER(nom) = LOWER(?)',
    [ctx.user.id, nom]
  );
  if (duplicate) {
    res.status(409).json({ error: 'Vous avez déjà un portail portant ce nom.' });
    return;
  }

  const ins = await execute(
    'INSERT INTO portails (user_id, nom, sous_titre, code_badge, theme_couleur, is_default) VALUES (?, ?, ?, ?, ?, 0)',
    [ctx.user.id, nom, sousTitre, codeBadge, themeCouleur]
  );

  if (seedStarter && ins.lastInsertId) {
    await seedGlarStarterForUser(ctx.user.id, ins.lastInsertId);
  }

  const created = await queryOne<DbPortail>('SELECT * FROM portails WHERE id = ?', [ins.lastInsertId]);
  const all = await listPortailsForUser(ctx.user.id);

  res.json({
    ok: true,
    portail: created ? sanitizePortail(created) : null,
    portails: all.map(sanitizePortail),
    message: `Portail « ${nom} » créé avec succès.`,
  });
}

export async function updatePortail(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;

  const portailId = Number(req.params.id || 0);
  const portail = await queryOne<DbPortail>('SELECT * FROM portails WHERE id = ? AND user_id = ?', [
    portailId,
    ctx.user.id,
  ]);
  if (!portail) {
    res.status(404).json({ error: 'Portail introuvable.' });
    return;
  }

  const nom = String(req.body?.nom ?? portail.nom).trim().slice(0, 120);
  const sousTitre = String(req.body?.sous_titre ?? portail.sous_titre).trim().slice(0, 180);
  const codeBadge = cleanBadge(req.body?.code_badge ?? portail.code_badge, nom);
  const themeRaw = String(req.body?.theme_couleur ?? portail.theme_couleur) as PortailTheme;
  const themeCouleur: PortailTheme = ALLOWED_THEMES.includes(themeRaw) ? themeRaw : portail.theme_couleur;

  if (nom.length < 2) {
    res.status(400).json({ error: 'Le nom du portail doit contenir au moins 2 caractères.' });
    return;
  }

  await execute(
    'UPDATE portails SET nom = ?, sous_titre = ?, code_badge = ?, theme_couleur = ? WHERE id = ? AND user_id = ?',
    [nom, sousTitre, codeBadge, themeCouleur, portailId, ctx.user.id]
  );

  const updated = await queryOne<DbPortail>('SELECT * FROM portails WHERE id = ?', [portailId]);
  const all = await listPortailsForUser(ctx.user.id);

  res.json({
    ok: true,
    portail: updated ? sanitizePortail(updated) : null,
    portails: all.map(sanitizePortail),
    message: 'Portail mis à jour.',
  });
}

export async function deletePortail(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;

  const portailId = Number(req.params.id || 0);
  const portail = await queryOne<DbPortail>('SELECT * FROM portails WHERE id = ? AND user_id = ?', [
    portailId,
    ctx.user.id,
  ]);
  if (!portail) {
    res.status(404).json({ error: 'Portail introuvable.' });
    return;
  }
  if (Number(portail.is_default) === 1) {
    res.status(400).json({ error: 'Le portail principal GLAR Portail ne peut pas être supprimé.' });
    return;
  }

  await execute('DELETE FROM portails WHERE id = ? AND user_id = ?', [portailId, ctx.user.id]);
  const all = await listPortailsForUser(ctx.user.id);

  res.json({
    ok: true,
    portails: all.map(sanitizePortail),
    message: `Portail « ${portail.nom} » supprimé.`,
  });
}
