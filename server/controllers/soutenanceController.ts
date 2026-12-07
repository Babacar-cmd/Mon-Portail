import type { Request, Response } from 'express';
import {
  DbSoutenance,
  DbSoutenancePlan,
  DbSoutenanceQuestion,
  DbSoutenanceTache,
  execute,
  queryAll,
  queryOne,
} from '../models/databaseModel.ts';
import { requireAuth, resolveActivePortail } from '../middleware/authMiddleware.ts';

const SOUT_MAX_TACHES = 100;
const SOUT_MAX_PLAN = 50;
const SOUT_MAX_QUESTIONS = 100;

function cleanLine(val: unknown, max: number): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function cleanText(val: unknown, max: number): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/\r\n?/g, '\n')
    .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

export async function getUserSoutenanceData(userId: number, portailId?: number) {
  const infos = portailId
    ? (await queryOne<DbSoutenance>('SELECT * FROM soutenance WHERE user_id = ? AND portail_id = ?', [
        userId,
        portailId,
      ])) || {
        user_id: userId,
        portail_id: portailId,
        titre: '',
        date_soutenance: null,
        lieu: '',
        jury: '',
        duree_min: null,
      }
    : (await queryOne<DbSoutenance>('SELECT * FROM soutenance WHERE user_id = ? ORDER BY id ASC LIMIT 1', [
        userId,
      ])) || {
        user_id: userId,
        portail_id: 0,
        titre: '',
        date_soutenance: null,
        lieu: '',
        jury: '',
        duree_min: null,
      };

  const taches = portailId
    ? await queryAll<DbSoutenanceTache>(
        'SELECT * FROM soutenance_taches WHERE user_id = ? AND portail_id = ? ORDER BY id ASC',
        [userId, portailId]
      )
    : await queryAll<DbSoutenanceTache>('SELECT * FROM soutenance_taches WHERE user_id = ? ORDER BY id ASC', [userId]);

  const plan = portailId
    ? await queryAll<DbSoutenancePlan>(
        'SELECT * FROM soutenance_plan WHERE user_id = ? AND portail_id = ? ORDER BY id ASC',
        [userId, portailId]
      )
    : await queryAll<DbSoutenancePlan>('SELECT * FROM soutenance_plan WHERE user_id = ? ORDER BY id ASC', [userId]);

  const questions = portailId
    ? await queryAll<DbSoutenanceQuestion>(
        'SELECT * FROM soutenance_questions WHERE user_id = ? AND portail_id = ? ORDER BY id ASC',
        [userId, portailId]
      )
    : await queryAll<DbSoutenanceQuestion>('SELECT * FROM soutenance_questions WHERE user_id = ? ORDER BY id ASC', [
        userId,
      ]);

  return { infos, taches, plan, questions };
}

export async function getSoutenance(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;
  res.json(await getUserSoutenanceData(ctx.user.id, Number(portail.id)));
}

export async function saveInfos(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const titre = cleanLine(req.body?.titre, 200);
  const lieu = cleanLine(req.body?.lieu, 150);
  const jury = cleanLine(req.body?.jury, 300);

  const rawDate = typeof req.body?.date_soutenance === 'string' ? req.body.date_soutenance.trim() : '';
  let dateSoutenance: string | null = null;
  if (rawDate !== '') {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(rawDate)) {
      res.status(400).json({ error: "La date n'est pas valide." });
      return;
    }
    dateSoutenance = rawDate.slice(0, 16) + ':00';
  }

  const rawDuree = req.body?.duree_min;
  let dureeMin: number | null = null;
  if (rawDuree !== null && rawDuree !== undefined && String(rawDuree).trim() !== '') {
    const parsed = Number(rawDuree);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 300) {
      res.status(400).json({ error: 'La durée de présentation doit être comprise entre 1 et 300 minutes.' });
      return;
    }
    dureeMin = parsed;
  }

  const existing = await queryOne<{ id: number }>(
    'SELECT id FROM soutenance WHERE user_id = ? AND portail_id = ?',
    [ctx.user.id, portail.id]
  );
  if (existing) {
    await execute(
      'UPDATE soutenance SET titre = ?, date_soutenance = ?, lieu = ?, jury = ?, duree_min = ? WHERE user_id = ? AND portail_id = ?',
      [titre, dateSoutenance, lieu, jury, dureeMin, ctx.user.id, portail.id]
    );
  } else {
    await execute(
      'INSERT INTO soutenance (user_id, portail_id, titre, date_soutenance, lieu, jury, duree_min) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [ctx.user.id, portail.id, titre, dateSoutenance, lieu, jury, dureeMin]
    );
  }

  res.json({
    ok: true,
    message: 'Informations enregistrées.',
    ...(await getUserSoutenanceData(ctx.user.id, Number(portail.id))),
  });
}

export async function addPlan(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const titre = cleanLine(req.body?.titre, 150);
  const minutes = Number(req.body?.minutes);
  if (!titre) {
    res.status(400).json({ error: "Donnez un titre à cette partie de l'exposé." });
    return;
  }
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
    res.status(400).json({ error: "La durée d'une partie doit être comprise entre 1 et 180 minutes." });
    return;
  }
  const cnt = await queryOne<{ c: number }>(
    'SELECT COUNT(*) AS c FROM soutenance_plan WHERE user_id = ? AND portail_id = ?',
    [ctx.user.id, portail.id]
  );
  if (Number(cnt?.c || 0) >= SOUT_MAX_PLAN) {
    res.status(400).json({ error: `Vous avez atteint la limite de ${SOUT_MAX_PLAN} parties.` });
    return;
  }
  await execute('INSERT INTO soutenance_plan (user_id, portail_id, titre, minutes) VALUES (?, ?, ?, ?)', [
    ctx.user.id,
    portail.id,
    titre,
    minutes,
  ]);
  res.json({ ok: true, ...(await getUserSoutenanceData(ctx.user.id, Number(portail.id))) });
}

export async function deletePlan(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;
  await execute('DELETE FROM soutenance_plan WHERE id = ? AND user_id = ? AND portail_id = ?', [
    Number(req.params.id || 0),
    ctx.user.id,
    portail.id,
  ]);
  res.json({ ok: true, ...(await getUserSoutenanceData(ctx.user.id, Number(portail.id))) });
}

export async function seedPlan(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const cnt = await queryOne<{ c: number }>(
    'SELECT COUNT(*) AS c FROM soutenance_plan WHERE user_id = ? AND portail_id = ?',
    [ctx.user.id, portail.id]
  );
  if (Number(cnt?.c || 0) === 0) {
    const defaults: Array<[string, number]> = [
      ['Introduction et contexte', 2],
      ['Problématique et objectifs', 2],
      ['Solution et réalisation', 5],
      ['Démonstration', 3],
      ['Bilan et perspectives', 2],
      ['Conclusion', 1],
    ];
    for (const [t, m] of defaults) {
      await execute('INSERT INTO soutenance_plan (user_id, portail_id, titre, minutes) VALUES (?, ?, ?, ?)', [
        ctx.user.id,
        portail.id,
        t,
        m,
      ]);
    }
  }
  res.json({ ok: true, ...(await getUserSoutenanceData(ctx.user.id, Number(portail.id))) });
}

export async function addQuestion(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const question = cleanLine(req.body?.question, 300);
  const reponse = cleanText(req.body?.reponse, 4000);
  if (!question) {
    res.status(400).json({ error: 'Écrivez la question du jury.' });
    return;
  }
  const cnt = await queryOne<{ c: number }>(
    'SELECT COUNT(*) AS c FROM soutenance_questions WHERE user_id = ? AND portail_id = ?',
    [ctx.user.id, portail.id]
  );
  if (Number(cnt?.c || 0) >= SOUT_MAX_QUESTIONS) {
    res.status(400).json({ error: `Vous avez atteint la limite de ${SOUT_MAX_QUESTIONS} questions.` });
    return;
  }
  await execute('INSERT INTO soutenance_questions (user_id, portail_id, question, reponse) VALUES (?, ?, ?, ?)', [
    ctx.user.id,
    portail.id,
    question,
    reponse,
  ]);
  res.json({ ok: true, ...(await getUserSoutenanceData(ctx.user.id, Number(portail.id))) });
}

export async function editQuestion(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const id = Number(req.params.id || 0);
  const question = cleanLine(req.body?.question, 300);
  const reponse = cleanText(req.body?.reponse, 4000);
  if (!question) {
    res.status(400).json({ error: 'Écrivez la question du jury.' });
    return;
  }
  await execute(
    'UPDATE soutenance_questions SET question = ?, reponse = ? WHERE id = ? AND user_id = ? AND portail_id = ?',
    [question, reponse, id, ctx.user.id, portail.id]
  );
  res.json({
    ok: true,
    message: 'Question modifiée.',
    ...(await getUserSoutenanceData(ctx.user.id, Number(portail.id))),
  });
}

export async function deleteQuestion(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  await execute('DELETE FROM soutenance_questions WHERE id = ? AND user_id = ? AND portail_id = ?', [
    Number(req.params.id || 0),
    ctx.user.id,
    portail.id,
  ]);
  res.json({ ok: true, ...(await getUserSoutenanceData(ctx.user.id, Number(portail.id))) });
}

export async function addTache(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const texte = cleanLine(req.body?.texte, 200);
  if (!texte) {
    res.status(400).json({ error: 'Écrivez la tâche à ajouter.' });
    return;
  }
  const cnt = await queryOne<{ c: number }>(
    'SELECT COUNT(*) AS c FROM soutenance_taches WHERE user_id = ? AND portail_id = ?',
    [ctx.user.id, portail.id]
  );
  if (Number(cnt?.c || 0) >= SOUT_MAX_TACHES) {
    res.status(400).json({ error: `Vous avez atteint la limite de ${SOUT_MAX_TACHES} tâches.` });
    return;
  }
  await execute('INSERT INTO soutenance_taches (user_id, portail_id, texte, fait) VALUES (?, ?, ?, 0)', [
    ctx.user.id,
    portail.id,
    texte,
  ]);
  res.json({ ok: true, ...(await getUserSoutenanceData(ctx.user.id, Number(portail.id))) });
}

export async function toggleTache(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const id = Number(req.params.id || 0);
  const fait = req.body?.fait ? 1 : 0;
  await execute('UPDATE soutenance_taches SET fait = ? WHERE id = ? AND user_id = ? AND portail_id = ?', [
    fait,
    id,
    ctx.user.id,
    portail.id,
  ]);
  res.json({ ok: true, ...(await getUserSoutenanceData(ctx.user.id, Number(portail.id))) });
}

export async function deleteTache(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  await execute('DELETE FROM soutenance_taches WHERE id = ? AND user_id = ? AND portail_id = ?', [
    Number(req.params.id || 0),
    ctx.user.id,
    portail.id,
  ]);
  res.json({ ok: true, ...(await getUserSoutenanceData(ctx.user.id, Number(portail.id))) });
}

export async function seedTaches(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const portail = await resolveActivePortail(req, res, ctx.user.id);
  if (!portail) return;

  const cnt = await queryOne<{ c: number }>(
    'SELECT COUNT(*) AS c FROM soutenance_taches WHERE user_id = ? AND portail_id = ?',
    [ctx.user.id, portail.id]
  );
  if (Number(cnt?.c || 0) === 0) {
    const defaults = [
      'Terminer la rédaction du mémoire',
      'Relire le mémoire et corriger les fautes',
      "Faire relire le mémoire par l'encadrant",
      'Imprimer et relier les exemplaires du jury',
      'Préparer le diaporama',
      'Prévoir une démonstration, et une version de secours sans connexion',
      "Répéter l'exposé à voix haute, chronomètre en main",
      'Préparer les réponses aux questions du jury',
      'Copier le diaporama sur une clé USB et en ligne',
      'Préparer la tenue et les pièces à apporter',
      "Repérer la salle et prévoir d'arriver en avance",
    ];
    for (const t of defaults) {
      await execute('INSERT INTO soutenance_taches (user_id, portail_id, texte, fait) VALUES (?, ?, ?, 0)', [
        ctx.user.id,
        portail.id,
        t,
      ]);
    }
  }
  res.json({ ok: true, ...(await getUserSoutenanceData(ctx.user.id, Number(portail.id))) });
}
