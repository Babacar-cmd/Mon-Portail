import fs from 'fs';
import path from 'path';
import type { Request, Response } from 'express';
import {
  DbDocument,
  DbNote,
  DbVideo,
  execute,
  queryAll,
  queryOne,
} from '../models/databaseModel.ts';
import { requireAuth } from '../middleware/authMiddleware.ts';
import { extractLegacyPptSlides, extractLegacyWordText } from '../services/legacyDocExtractor.ts';

const ALLOWED_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt']);
export const PREVIEWABLE_EXTENSIONS = new Set(['pdf', 'txt', 'doc', 'docx', 'ppt', 'pptx']);
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const MIME_MAP: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain; charset=utf-8',
};

function verifyMagicBytes(buf: Buffer, ext: string): boolean {
  if (buf.length === 0) return false;
  const head = buf.subarray(0, 8);
  switch (ext) {
    case 'pdf':
      return head.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'doc':
      return (
        head.equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) ||
        head.subarray(0, 5).toString('ascii') === '{\\rtf'
      );
    case 'xls':
    case 'ppt':
      return head.equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
    case 'docx':
    case 'xlsx':
    case 'pptx':
      return head.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    case 'txt':
      return !buf.subarray(0, 8192).includes(0);
    default:
      return false;
  }
}

async function getOwnedMatiere(matiereId: number, userId: number) {
  return queryOne<{
    id: number;
    nom_matiere: string;
    ue_id: number;
    statut: string;
    nom_ue: string;
    nom_semestre: string;
  }>(
    `SELECT m.*, u.nom_ue, s.nom_semestre
     FROM matieres m
     JOIN ues u ON m.ue_id = u.id
     JOIN semestres s ON u.semestre_id = s.id
     WHERE m.id = ? AND u.user_id = ?`,
    [matiereId, userId]
  );
}

export async function getMatiereDetail(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;

  const matiereId = Number(req.params.id || 0);
  const matiere = await getOwnedMatiere(matiereId, ctx.user.id);
  if (!matiere) {
    res.status(404).json({ error: 'Matière introuvable.' });
    return;
  }

  const docsRaw = await queryAll<DbDocument>(
    'SELECT id, matiere_id, document_path, document_name, file_size, mime_type, created_at FROM documents WHERE matiere_id = ? ORDER BY id DESC',
    [matiereId]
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

  const videos = await queryAll<DbVideo>(
    'SELECT id, user_id, matiere_id, titre, youtube_id, created_at FROM videos WHERE user_id = ? AND matiere_id = ? ORDER BY id DESC',
    [ctx.user.id, matiereId]
  );

  const notes = await queryAll<DbNote>(
    'SELECT id, matiere_id, titre, contenu, created_at FROM notes WHERE matiere_id = ? ORDER BY id DESC',
    [matiereId]
  );

  res.json({
    matiere: {
      id: Number(matiere.id),
      nom_matiere: matiere.nom_matiere,
      ue_id: Number(matiere.ue_id),
      statut: matiere.statut,
      nom_ue: matiere.nom_ue,
      nom_semestre: matiere.nom_semestre,
    },
    documents,
    videos,
    notes,
  });
}

export async function uploadDocuments(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;

  const matiereId = Number(req.params.id || 0);
  const matiere = await getOwnedMatiere(matiereId, ctx.user.id);
  if (!matiere) {
    res.status(404).json({ error: 'Matière introuvable.' });
    return;
  }

  const files = Array.isArray(req.body?.files) ? req.body.files : [];
  if (files.length === 0) {
    res.status(400).json({ error: 'Aucun fichier sélectionné.' });
    return;
  }

  let ajoutes = 0;
  const refuses: string[] = [];

  for (const item of files.slice(0, 15)) {
    const rawName = path.basename(String(item?.name || 'fichier')).slice(0, 200);
    const ext = path.extname(rawName).replace('.', '').toLowerCase();
    const b64 = String(item?.dataBase64 || '');

    if (!ALLOWED_EXTENSIONS.has(ext)) {
      refuses.push(`${rawName} : type non autorisé (PDF, Word, Excel, PowerPoint ou texte).`);
      continue;
    }

    const cleanB64 = b64.includes(',') ? b64.split(',').pop() || '' : b64;
    const buf = Buffer.from(cleanB64, 'base64');
    if (buf.length === 0) {
      refuses.push(`${rawName} : fichier vide ou illisible.`);
      continue;
    }
    if (buf.length > MAX_UPLOAD_BYTES) {
      refuses.push(`${rawName} : dépasse la limite de 25 Mo.`);
      continue;
    }
    if (!verifyMagicBytes(buf, ext)) {
      refuses.push(`${rawName} : le contenu ne correspond pas à un fichier .${ext}.`);
      continue;
    }

    const storedPath = `db:${Date.now()}-${Math.random().toString(16).slice(2, 10)}.${ext}`;
    await execute(
      'INSERT INTO documents (matiere_id, document_path, document_name, file_size, mime_type, file_data_base64) VALUES (?, ?, ?, ?, ?, ?)',
      [matiereId, storedPath, rawName, buf.length, MIME_MAP[ext], cleanB64]
    );
    ajoutes++;
  }

  res.json({ ok: true, ajoutes, refuses });
}

export async function serveDocument(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;

  const docId = Number(req.params.id || 0);
  const doc = await queryOne<DbDocument & { owner_id: number }>(
    `SELECT d.*, u.user_id AS owner_id
     FROM documents d
     JOIN matieres m ON d.matiere_id = m.id
     JOIN ues u ON m.ue_id = u.id
     WHERE d.id = ?`,
    [docId]
  );

  if (!doc) {
    res.status(404).send('Document introuvable.');
    return;
  }
  if (Number(doc.owner_id) !== ctx.user.id && ctx.user.role !== 'admin') {
    res.status(403).send('Accès refusé.');
    return;
  }

  const ext = path.extname(doc.document_name).replace('.', '').toLowerCase();
  const contentType = doc.mime_type || MIME_MAP[ext];
  if (!contentType) {
    res.status(403).send('Type de fichier non autorisé.');
    return;
  }

  const download = req.query.dl === '1';
  const asciiName = doc.document_name.replace(/[^A-Za-z0-9._-]/g, '_');
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
  if (ext !== 'pdf' && ext !== 'txt') {
    res.setHeader('Content-Security-Policy', 'sandbox');
  }
  res.setHeader(
    'Content-Disposition',
    `${download ? 'attachment' : 'inline'}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(doc.document_name)}`
  );

  if (doc.document_path.startsWith('asset:')) {
    const baseDir = path.resolve(process.cwd(), 'public/assets/aistudio');
    const relFile = path.basename(doc.document_path.slice('asset:'.length));
    const resolved = path.resolve(baseDir, relFile);
    if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).send('Fichier introuvable.');
      return;
    }
    res.sendFile(resolved);
    return;
  }

  if (doc.file_data_base64) {
    const buf = Buffer.from(doc.file_data_base64, 'base64');
    res.setHeader('Content-Length', String(buf.length));
    res.send(buf);
    return;
  }

  res.status(404).send('Fichier introuvable.');
}

function readDocumentBuffer(doc: DbDocument): Buffer | null {
  if (doc.document_path.startsWith('asset:')) {
    const baseDir = path.resolve(process.cwd(), 'public/assets/aistudio');
    const relFile = path.basename(doc.document_path.slice('asset:'.length));
    const resolved = path.resolve(baseDir, relFile);
    if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
      return null;
    }
    return fs.readFileSync(resolved);
  }
  if (doc.file_data_base64) {
    return Buffer.from(doc.file_data_base64, 'base64');
  }
  return null;
}

export async function previewDocumentExtracted(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;

  const docId = Number(req.params.id || 0);
  const doc = await queryOne<DbDocument & { owner_id: number }>(
    `SELECT d.*, u.user_id AS owner_id
     FROM documents d
     JOIN matieres m ON d.matiere_id = m.id
     JOIN ues u ON m.ue_id = u.id
     WHERE d.id = ?`,
    [docId]
  );

  if (!doc) {
    res.status(404).json({ error: 'Document introuvable.' });
    return;
  }
  if (Number(doc.owner_id) !== ctx.user.id && ctx.user.role !== 'admin') {
    res.status(403).json({ error: 'Accès refusé.' });
    return;
  }

  const buf = readDocumentBuffer(doc);
  if (!buf) {
    res.status(404).json({ error: 'Fichier introuvable.' });
    return;
  }

  const ext = path.extname(doc.document_name).replace('.', '').toLowerCase();
  if (ext === 'doc') {
    const extracted = await extractLegacyWordText(buf);
    res.json({ kind: 'doc-legacy', format: extracted.format, text: extracted.text });
    return;
  }

  if (ext === 'ppt') {
    const slides = await extractLegacyPptSlides(buf);
    res.json({ kind: 'ppt-legacy', slides });
    return;
  }

  res.status(400).json({ error: 'Extraction serveur réservée aux formats .doc et .ppt.' });
}

export async function deleteDocument(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const matiereId = Number(req.params.id || 0);
  const docId = Number(req.params.docId || 0);
  const matiere = await getOwnedMatiere(matiereId, ctx.user.id);
  if (!matiere) {
    res.status(404).json({ error: 'Matière introuvable.' });
    return;
  }
  await execute('DELETE FROM documents WHERE id = ? AND matiere_id = ?', [docId, matiereId]);
  res.json({ ok: true });
}

export async function addNote(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const matiereId = Number(req.params.id || 0);
  const matiere = await getOwnedMatiere(matiereId, ctx.user.id);
  if (!matiere) {
    res.status(404).json({ error: 'Matière introuvable.' });
    return;
  }
  const titre = String(req.body?.titre || '').trim().slice(0, 150);
  const contenu = String(req.body?.contenu || '').trim().slice(0, 10000);
  if (!titre || !contenu) {
    res.status(400).json({ error: 'Titre et contenu requis.' });
    return;
  }
  await execute('INSERT INTO notes (matiere_id, titre, contenu) VALUES (?, ?, ?)', [
    matiereId,
    titre,
    contenu,
  ]);
  res.json({ ok: true });
}

export async function editNote(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const matiereId = Number(req.params.id || 0);
  const noteId = Number(req.params.noteId || 0);
  const matiere = await getOwnedMatiere(matiereId, ctx.user.id);
  if (!matiere) {
    res.status(404).json({ error: 'Matière introuvable.' });
    return;
  }
  const titre = String(req.body?.titre || '').trim().slice(0, 150);
  const contenu = String(req.body?.contenu || '').trim().slice(0, 10000);
  if (!titre || !contenu) {
    res.status(400).json({ error: 'Titre et contenu requis.' });
    return;
  }
  await execute('UPDATE notes SET titre = ?, contenu = ? WHERE id = ? AND matiere_id = ?', [
    titre,
    contenu,
    noteId,
    matiereId,
  ]);
  res.json({ ok: true });
}

export async function deleteNote(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;
  const matiereId = Number(req.params.id || 0);
  const noteId = Number(req.params.noteId || 0);
  const matiere = await getOwnedMatiere(matiereId, ctx.user.id);
  if (!matiere) {
    res.status(404).json({ error: 'Matière introuvable.' });
    return;
  }
  await execute('DELETE FROM notes WHERE id = ? AND matiere_id = ?', [noteId, matiereId]);
  res.json({ ok: true });
}
