import type { Request, Response } from 'express';
import path from 'path';
import {
  createRecoveryCodeForUser,
  DbDocument,
  DbNote,
  DbPortail,
  DbUser,
  DbVideo,
  execute,
  hashPassword,
  listPortailsForUser,
  queryAll,
  queryOne,
  seedGlarStarterForUser,
  validatePasswordRule,
} from '../models/databaseModel.ts';
import { requireAdmin } from '../middleware/authMiddleware.ts';
import { buildUserProgrammeTree } from './programmeController.ts';
import { getUserSoutenanceData } from './soutenanceController.ts';
import { PREVIEWABLE_EXTENSIONS } from './matiereController.ts';

export async function getAdminOverview(req: Request, res: Response): Promise<void> {
  const ctx = await requireAdmin(req, res);
  if (!ctx) return;

  const users = await queryAll<DbUser>('SELECT * FROM users ORDER BY role DESC, id ASC');

  const userSummaries = await Promise.all(
    users.map(async (u) => {
      const uid = Number(u.id);
      const tree = await buildUserProgrammeTree(uid);
      const portails = await listPortailsForUser(uid);
      const docs = await queryOne<{ c: number }>(
        `SELECT COUNT(*) AS c FROM documents d
         JOIN matieres m ON d.matiere_id = m.id
         JOIN ues ue ON m.ue_id = ue.id
         WHERE ue.user_id = ?`,
        [u.id]
      );
      const notes = await queryOne<{ c: number }>(
        `SELECT COUNT(*) AS c FROM notes n
         JOIN matieres m ON n.matiere_id = m.id
         JOIN ues ue ON m.ue_id = ue.id
         WHERE ue.user_id = ?`,
        [u.id]
      );
      const videos = await queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM videos WHERE user_id = ?', [u.id]);
      const sout = await queryOne<{ titre: string; date_soutenance: string | null }>(
        'SELECT titre, date_soutenance FROM soutenance WHERE user_id = ? ORDER BY id ASC LIMIT 1',
        [u.id]
      );
      const taches = await queryOne<{ total: number; done: number }>(
        'SELECT COUNT(*) AS total, SUM(CASE WHEN fait = 1 THEN 1 ELSE 0 END) AS done FROM soutenance_taches WHERE user_id = ?',
        [u.id]
      );

      return {
        id: uid,
        username: u.username,
        email: u.email || null,
        email_verified: Number(u.email_verified) === 1,
        role: u.role,
        is_active: Number(u.is_active) === 1,
        has_recovery_code: Boolean(u.recovery_hash),
        created_at: u.created_at,
        last_login_at: u.last_login_at,
        stats: {
          portails: portails.length,
          semestres: tree.totals.semestres,
          ues: tree.totals.ues,
          matieres: tree.totals.matieres,
          tally: tree.global,
          documents: Number(docs?.c || 0),
          notes: Number(notes?.c || 0),
          videos: Number(videos?.c || 0),
          soutenance_titre: sout?.titre || '',
          soutenance_date: sout?.date_soutenance || null,
          soutenance_taches_total: Number(taches?.total || 0),
          soutenance_taches_done: Number(taches?.done || 0),
        },
      };
    })
  );

  const globalTotals = userSummaries.reduce(
    (acc, item) => {
      acc.totalUsers += 1;
      if (item.is_active) acc.activeUsers += 1;
      acc.portails += item.stats.portails;
      acc.semestres += item.stats.semestres;
      acc.ues += item.stats.ues;
      acc.matieres += item.stats.matieres;
      acc.tally.v += item.stats.tally.v;
      acc.tally.e += item.stats.tally.e;
      acc.tally.a += item.stats.tally.a;
      acc.documents += item.stats.documents;
      acc.notes += item.stats.notes;
      acc.videos += item.stats.videos;
      if (item.stats.soutenance_titre || item.stats.soutenance_date) acc.soutenances += 1;
      return acc;
    },
    {
      totalUsers: 0,
      activeUsers: 0,
      portails: 0,
      semestres: 0,
      ues: 0,
      matieres: 0,
      tally: { v: 0, e: 0, a: 0 },
      documents: 0,
      notes: 0,
      videos: 0,
      soutenances: 0,
    }
  );

  res.json({
    globalTotals,
    users: userSummaries,
  });
}

export async function inspectUserSpace(req: Request, res: Response): Promise<void> {
  const ctx = await requireAdmin(req, res);
  if (!ctx) return;

  const targetId = Number(req.params.id || 0);
  const target = await queryOne<DbUser>('SELECT * FROM users WHERE id = ?', [targetId]);
  if (!target) {
    res.status(404).json({ error: 'Utilisateur introuvable.' });
    return;
  }

  const portails = await listPortailsForUser(targetId);
  const programme = await buildUserProgrammeTree(targetId);
  const docsRaw = await queryAll<DbDocument>(
    `SELECT d.id, d.matiere_id, d.document_name, d.file_size, d.mime_type, d.created_at
     FROM documents d
     JOIN matieres m ON d.matiere_id = m.id
     JOIN ues u ON m.ue_id = u.id
     WHERE u.user_id = ?
     ORDER BY d.id DESC`,
    [targetId]
  );
  const documents = docsRaw.map((d) => {
    const ext = path.extname(d.document_name).replace('.', '').toLowerCase();
    return {
      id: Number(d.id),
      matiere_id: Number(d.matiere_id),
      document_name: d.document_name,
      file_size: Number(d.file_size || 0),
      ext,
      ouvrable: PREVIEWABLE_EXTENSIONS.has(ext),
      created_at: d.created_at,
    };
  });

  const notes = await queryAll<DbNote>(
    `SELECT n.id, n.matiere_id, n.titre, n.contenu, n.created_at
     FROM notes n
     JOIN matieres m ON n.matiere_id = m.id
     JOIN ues u ON m.ue_id = u.id
     WHERE u.user_id = ?
     ORDER BY n.id DESC`,
    [targetId]
  );

  const videos = await queryAll<DbVideo>(
    'SELECT id, user_id, portail_id, matiere_id, titre, youtube_id, created_at FROM videos WHERE user_id = ? ORDER BY id DESC',
    [targetId]
  );

  const soutenance = await getUserSoutenanceData(targetId);

  res.json({
    user: {
      id: Number(target.id),
      username: target.username,
      email: target.email || null,
      email_verified: Number(target.email_verified) === 1,
      role: target.role,
      is_active: Number(target.is_active) === 1,
      has_recovery_code: Boolean(target.recovery_hash),
      created_at: target.created_at,
      last_login_at: target.last_login_at,
    },
    portails: portails.map((p: DbPortail) => ({
      id: Number(p.id),
      user_id: Number(p.user_id),
      nom: p.nom,
      sous_titre: p.sous_titre || '',
      code_badge: p.code_badge || 'L3',
      theme_couleur: p.theme_couleur || 'emerald',
      is_default: Number(p.is_default) === 1,
      created_at: p.created_at,
    })),
    programme,
    documents,
    notes,
    videos,
    soutenance,
  });
}

export async function manageUser(req: Request, res: Response): Promise<void> {
  const ctx = await requireAdmin(req, res);
  if (!ctx) return;

  const targetId = Number(req.params.id || 0);
  const target = await queryOne<DbUser>('SELECT * FROM users WHERE id = ?', [targetId]);
  if (!target) {
    res.status(404).json({ error: 'Utilisateur introuvable.' });
    return;
  }

  const action = String(req.body?.action || '');

  if (action === 'toggle_active') {
    if (targetId === ctx.user.id) {
      res.status(400).json({ error: 'Vous ne pouvez pas suspendre votre propre compte administrateur.' });
      return;
    }
    const nextActive = Number(target.is_active) === 1 ? 0 : 1;
    await execute('UPDATE users SET is_active = ?, min_session_ts = ? WHERE id = ?', [
      nextActive,
      nextActive === 0 ? Date.now() : Number(target.min_session_ts || 0),
      targetId,
    ]);
    res.json({
      ok: true,
      message: nextActive === 1 ? 'Compte réactivé.' : 'Compte suspendu.',
    });
    return;
  }

  if (action === 'verify_email') {
    await execute('UPDATE users SET email_verified = 1, email_verified_at = ? WHERE id = ?', [
      new Date().toISOString(),
      targetId,
    ]);
    await execute('DELETE FROM email_verifications WHERE user_id = ?', [targetId]);
    res.json({ ok: true, message: `Adresse e-mail validée pour ${target.username}.` });
    return;
  }

  if (action === 'set_role') {
    const nextRole = req.body?.role === 'admin' ? 'admin' : 'user';
    if (targetId === ctx.user.id && nextRole !== 'admin') {
      res.status(400).json({ error: 'Vous ne pouvez pas retirer vos propres droits administrateur.' });
      return;
    }
    await execute('UPDATE users SET role = ? WHERE id = ?', [nextRole, targetId]);
    res.json({ ok: true, message: `Rôle mis à jour : ${nextRole === 'admin' ? 'Administrateur' : 'Étudiant'}.` });
    return;
  }

  if (action === 'reset_recovery') {
    const recoveryCode = await createRecoveryCodeForUser(targetId);
    res.json({
      ok: true,
      recoveryCode,
      message: `Nouveau code de récupération généré pour ${target.username}.`,
    });
    return;
  }

  if (action === 'set_password') {
    const newPassword = String(req.body?.newPassword || '').trim();
    const err = validatePasswordRule(newPassword);
    if (err) {
      res.status(400).json({ error: err });
      return;
    }
    await execute('UPDATE users SET password = ?, min_session_ts = ? WHERE id = ?', [
      hashPassword(newPassword),
      Date.now(),
      targetId,
    ]);
    res.json({ ok: true, message: `Mot de passe réinitialisé pour ${target.username}.` });
    return;
  }

  if (action === 'seed_starter') {
    await seedGlarStarterForUser(targetId);
    res.json({ ok: true, message: `Programme L3 GLAR importé dans GLAR Portail de ${target.username}.` });
    return;
  }

  if (action === 'delete_user') {
    if (targetId === ctx.user.id) {
      res.status(400).json({ error: 'Vous ne pouvez pas supprimer votre propre compte administrateur.' });
      return;
    }
    await execute('DELETE FROM users WHERE id = ?', [targetId]);
    res.json({ ok: true, message: `Le compte ${target.username} et toutes ses données ont été supprimés.` });
    return;
  }

  res.status(400).json({ error: 'Action administrateur inconnue.' });
}

export async function adminDeleteContent(req: Request, res: Response): Promise<void> {
  const ctx = await requireAdmin(req, res);
  if (!ctx) return;

  const targetUserId = Number(req.params.id || 0);
  const kind = String(req.body?.kind || '');
  const itemId = Number(req.body?.itemId || 0);

  if (!targetUserId || !itemId) {
    res.status(400).json({ error: 'Paramètres invalides.' });
    return;
  }

  if (kind === 'portail') {
    await execute('DELETE FROM portails WHERE id = ? AND user_id = ? AND is_default = 0', [itemId, targetUserId]);
  } else if (kind === 'document') {
    await execute(
      'DELETE FROM documents WHERE id = ? AND matiere_id IN (SELECT m.id FROM matieres m JOIN ues u ON m.ue_id = u.id WHERE u.user_id = ?)',
      [itemId, targetUserId]
    );
  } else if (kind === 'note') {
    await execute(
      'DELETE FROM notes WHERE id = ? AND matiere_id IN (SELECT m.id FROM matieres m JOIN ues u ON m.ue_id = u.id WHERE u.user_id = ?)',
      [itemId, targetUserId]
    );
  } else if (kind === 'video') {
    await execute('DELETE FROM videos WHERE id = ? AND user_id = ?', [itemId, targetUserId]);
  } else if (kind === 'semestre') {
    await execute(
      'DELETE FROM videos WHERE user_id = ? AND matiere_id IN (SELECT m.id FROM matieres m JOIN ues u ON m.ue_id = u.id WHERE u.semestre_id = ?)',
      [targetUserId, itemId]
    );
    await execute('DELETE FROM semestres WHERE id = ? AND user_id = ?', [itemId, targetUserId]);
  } else if (kind === 'ue') {
    await execute(
      'DELETE FROM videos WHERE user_id = ? AND matiere_id IN (SELECT id FROM matieres WHERE ue_id = ?)',
      [targetUserId, itemId]
    );
    await execute('DELETE FROM ues WHERE id = ? AND user_id = ?', [itemId, targetUserId]);
  } else if (kind === 'matiere') {
    await execute('DELETE FROM videos WHERE user_id = ? AND matiere_id = ?', [targetUserId, itemId]);
    await execute(
      'DELETE FROM matieres WHERE id = ? AND ue_id IN (SELECT id FROM ues WHERE user_id = ?)',
      [itemId, targetUserId]
    );
  } else {
    res.status(400).json({ error: 'Type de contenu invalide.' });
    return;
  }

  res.json({ ok: true, message: 'Élément supprimé par supervision.' });
}
