import type { Request, Response } from 'express';
import {
  DbMatiere,
  DbSemestre,
  DbUe,
  execute,
  MatiereStatut,
  queryAll,
  queryOne,
  seedGlarStarterForUser,
} from '../models/databaseModel.ts';
import { requireAuth, resolveActivePortail } from '../middleware/authMiddleware.ts';

export interface Tally {
  v: number;
  e: number;
  a: number;
}

function emptyTally(): Tally {
  return { v: 0, e: 0, a: 0 };
}

function addStatut(tally: Tally, statut: string): void {
  if (statut === 'Revisée') tally.v++;
  else if (statut === 'En cours') tally.e++;
  else tally.a++;
}

export async function buildUserProgrammeTree(userId: number, portailId?: number) {
  const semestres = portailId
    ? await queryAll<DbSemestre>(
        'SELECT * FROM semestres WHERE user_id = ? AND portail_id = ? ORDER BY id ASC',
        [userId, portailId]
      )
    : await queryAll<DbSemestre>('SELECT * FROM semestres WHERE user_id = ? ORDER BY id ASC', [userId]);

  const ues = portailId
    ? await queryAll<DbUe>('SELECT * FROM ues WHERE user_id = ? AND portail_id = ? ORDER BY id DESC', [
        userId,
        portailId,
      ])
    : await queryAll<DbUe>('SELECT * FROM ues WHERE user_id = ? ORDER BY id DESC', [userId]);

  const matieres = portailId
    ? await queryAll<DbMatiere & { docs_count: number; notes_count: number; videos_count: number }>(
        `SELECT m.*,
          (SELECT COUNT(*) FROM documents d WHERE d.matiere_id = m.id) AS docs_count,
          (SELECT COUNT(*) FROM notes n WHERE n.matiere_id = m.id) AS notes_count,
          (SELECT COUNT(*) FROM videos v WHERE v.matiere_id = m.id) AS videos_count
         FROM matieres m
         JOIN ues u ON m.ue_id = u.id
         WHERE u.user_id = ? AND u.portail_id = ?
         ORDER BY m.id DESC`,
        [userId, portailId]
      )
    : await queryAll<DbMatiere & { docs_count: number; notes_count: number; videos_count: number }>(
        `SELECT m.*,
          (SELECT COUNT(*) FROM documents d WHERE d.matiere_id = m.id) AS docs_count,
          (SELECT COUNT(*) FROM notes n WHERE n.matiere_id = m.id) AS notes_count,
          (SELECT COUNT(*) FROM videos v WHERE v.matiere_id = m.id) AS videos_count
         FROM matieres m
         JOIN ues u ON m.ue_id = u.id
         WHERE u.user_id = ?
         ORDER BY m.id DESC`,
        [userId]
      );

  const global = emptyTally();
  const structuredSemestres = semestres.map((sem) => {
    const semTally = emptyTally();
    const semUes = ues
      .filter((u) => Number(u.semestre_id) === Number(sem.id))
      .map((ue) => {
        const ueTally = emptyTally();
        const ueMats = matieres
          .filter((m) => Number(m.ue_id) === Number(ue.id))
          .map((m) => {
            addStatut(ueTally, m.statut);
            addStatut(semTally, m.statut);
            addStatut(global, m.statut);
            return {
              id: Number(m.id),
              nom_matiere: m.nom_matiere,
              ue_id: Number(m.ue_id),
              statut: m.statut,
              docs_count: Number(m.docs_count || 0),
              notes_count: Number(m.notes_count || 0),
              videos_count: Number(m.videos_count || 0),
            };
          });
        return {
          id: Number(ue.id),
          nom_ue: ue.nom_ue,
          user_id: Number(ue.user_id),
          portail_id: Number(ue.portail_id),
          semestre_id: Number(ue.semestre_id),
          tally: ueTally,
          matieres: ueMats,
        };
      });

    return {
      id: Number(sem.id),
      nom_semestre: sem.nom_semestre,
      user_id: Number(sem.user_id),
      portail_id: Number(sem.portail_id),
      tally: semTally,
      ues: semUes,
    };
  });

  return {
    semestres: structuredSemestres,
    global,
    totals: {
      semestres: semestres.length,
      ues: ues.length,
      matieres: matieres.length,
    },
  };
}

export async function getProgramme(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;
  const data = await buildUserProgrammeTree(ctx.user.id, Number(portail.id));
  res.json(data);
}

export async function importStarter(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;
  await seedGlarStarterForUser(ctx.user.id, Number(portail.id));
  const data = await buildUserProgrammeTree(ctx.user.id, Number(portail.id));
  res.json({ ok: true, ...data });
}

export async function addSemestre(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const nom = String(req.body?.nom_semestre || '').trim().slice(0, 120);
  if (!nom) {
    res.status(400).json({ error: 'Le nom du semestre est requis.' });
    return;
  }
  await execute('INSERT INTO semestres (nom_semestre, user_id, portail_id) VALUES (?, ?, ?)', [
    nom,
    ctx.user.id,
    portail.id,
  ]);
  const data = await buildUserProgrammeTree(ctx.user.id, Number(portail.id));
  res.json({ ok: true, ...data });
}

export async function addUe(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const nom = String(req.body?.nom_ue || '').trim().slice(0, 120);
  const semestreId = Number(req.body?.semestre_id || 0);
  if (!nom || !semestreId) {
    res.status(400).json({ error: "Le semestre et le nom de l'UE sont requis." });
    return;
  }
  const sem = await queryOne<DbSemestre>(
    'SELECT id, portail_id FROM semestres WHERE id = ? AND user_id = ? AND portail_id = ?',
    [semestreId, ctx.user.id, portail.id]
  );
  if (!sem) {
    res.status(404).json({ error: 'Semestre introuvable dans ce portail.' });
    return;
  }
  await execute('INSERT INTO ues (nom_ue, user_id, portail_id, semestre_id) VALUES (?, ?, ?, ?)', [
    nom,
    ctx.user.id,
    portail.id,
    semestreId,
  ]);
  const data = await buildUserProgrammeTree(ctx.user.id, Number(portail.id));
  res.json({ ok: true, ...data });
}

export async function addMatiere(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const nom = String(req.body?.nom_matiere || '').trim().slice(0, 120);
  const ueId = Number(req.body?.ue_id || 0);
  if (!nom || !ueId) {
    res.status(400).json({ error: "L'UE et le nom de la matière sont requis." });
    return;
  }
  const ue = await queryOne<DbUe>('SELECT id FROM ues WHERE id = ? AND user_id = ? AND portail_id = ?', [
    ueId,
    ctx.user.id,
    portail.id,
  ]);
  if (!ue) {
    res.status(404).json({ error: 'UE introuvable dans ce portail.' });
    return;
  }
  await execute('INSERT INTO matieres (nom_matiere, ue_id, statut) VALUES (?, ?, ?)', [
    nom,
    ueId,
    'A revoir',
  ]);
  const data = await buildUserProgrammeTree(ctx.user.id, Number(portail.id));
  res.json({ ok: true, ...data });
}

export async function renameItem(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const type = String(req.body?.type || '');
  const id = Number(req.body?.id || 0);
  const nom = String(req.body?.nom || '').trim().slice(0, 120);
  if (!nom || !id) {
    res.status(400).json({ error: 'Nouveau nom invalide.' });
    return;
  }

  if (type === 'semestre') {
    await execute('UPDATE semestres SET nom_semestre = ? WHERE id = ? AND user_id = ? AND portail_id = ?', [
      nom,
      id,
      ctx.user.id,
      portail.id,
    ]);
  } else if (type === 'ue') {
    await execute('UPDATE ues SET nom_ue = ? WHERE id = ? AND user_id = ? AND portail_id = ?', [
      nom,
      id,
      ctx.user.id,
      portail.id,
    ]);
  } else if (type === 'matiere') {
    await execute(
      'UPDATE matieres SET nom_matiere = ? WHERE id = ? AND ue_id IN (SELECT id FROM ues WHERE user_id = ? AND portail_id = ?)',
      [nom, id, ctx.user.id, portail.id]
    );
  } else {
    res.status(400).json({ error: 'Type de renommage inconnu.' });
    return;
  }

  const data = await buildUserProgrammeTree(ctx.user.id, Number(portail.id));
  res.json({ ok: true, ...data });
}

export async function updateMatiereStatut(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const matiereId = Number(req.params.id || 0);
  const statut = String(req.body?.statut || '') as MatiereStatut;
  if (!['A revoir', 'En cours', 'Revisée'].includes(statut)) {
    res.status(400).json({ error: 'Statut invalide.' });
    return;
  }

  await execute(
    'UPDATE matieres SET statut = ? WHERE id = ? AND ue_id IN (SELECT id FROM ues WHERE user_id = ? AND portail_id = ?)',
    [statut, matiereId, ctx.user.id, portail.id]
  );
  const data = await buildUserProgrammeTree(ctx.user.id, Number(portail.id));
  res.json({ ok: true, ...data });
}

export async function deleteSemestre(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const id = Number(req.params.id || 0);
  await execute(
    'DELETE FROM videos WHERE user_id = ? AND matiere_id IN (SELECT m.id FROM matieres m JOIN ues u ON m.ue_id = u.id WHERE u.semestre_id = ? AND u.portail_id = ?)',
    [ctx.user.id, id, portail.id]
  );
  await execute('DELETE FROM semestres WHERE id = ? AND user_id = ? AND portail_id = ?', [
    id,
    ctx.user.id,
    portail.id,
  ]);
  const data = await buildUserProgrammeTree(ctx.user.id, Number(portail.id));
  res.json({ ok: true, ...data });
}

export async function deleteUe(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const id = Number(req.params.id || 0);
  await execute(
    'DELETE FROM videos WHERE user_id = ? AND matiere_id IN (SELECT id FROM matieres WHERE ue_id = ?)',
    [ctx.user.id, id]
  );
  await execute('DELETE FROM ues WHERE id = ? AND user_id = ? AND portail_id = ?', [
    id,
    ctx.user.id,
    portail.id,
  ]);
  const data = await buildUserProgrammeTree(ctx.user.id, Number(portail.id));
  res.json({ ok: true, ...data });
}

export async function deleteMatiere(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const id = Number(req.params.id || 0);
  await execute('DELETE FROM videos WHERE user_id = ? AND matiere_id = ?', [ctx.user.id, id]);
  await execute(
    'DELETE FROM matieres WHERE id = ? AND ue_id IN (SELECT id FROM ues WHERE user_id = ? AND portail_id = ?)',
    [id, ctx.user.id, portail.id]
  );
  const data = await buildUserProgrammeTree(ctx.user.id, Number(portail.id));
  res.json({ ok: true, ...data });
}
