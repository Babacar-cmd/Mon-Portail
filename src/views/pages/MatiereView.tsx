import { FormEvent, useRef, useState } from 'react';
import { ChevronRight, Download, Eye, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useMatiereController } from '../../controllers/useMatiereController';
import type { MatiereStatut, NoteItem } from '../../models/types';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { Modal } from '../components/Modal';
import { formatBytes, statutToneClass } from '../components/TricolorBar';
import { VideoSection } from '../components/VideoSection';

function extClass(ext: string): string {
  if (ext === 'pdf') return 'bg-[var(--rouge-tint)] text-[var(--rouge-ink)]';
  if (ext === 'doc' || ext === 'docx') return 'bg-[#e1ecfa] text-[#1b4c96]';
  if (ext === 'ppt' || ext === 'pptx') return 'bg-[#fde8d6] text-[#96470a]';
  if (ext === 'xls' || ext === 'xlsx') return 'bg-[var(--vert-tint)] text-[var(--vert-ink)]';
  return 'bg-[var(--line-soft)] text-[var(--ink-soft)]';
}

export function MatiereView({
  matiereId,
  onBack,
  notify,
}: {
  matiereId: number;
  onBack: () => void;
  notify: (kind: 'success' | 'error', text: string) => void;
}) {
  const {
    data,
    loading,
    busy,
    preview,
    closePreview,
    updateStatut,
    uploadFiles,
    openDocument,
    deleteDocument,
    addVideo,
    renameVideo,
    deleteVideo,
    addNote,
    editNote,
    deleteNote,
  } = useMatiereController(matiereId, notify);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [activeVideoId, setActiveVideoId] = useState<number | null>(null);

  const [noteTitre, setNoteTitre] = useState('');
  const [noteContenu, setNoteContenu] = useState('');
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [editNoteTitre, setEditNoteTitre] = useState('');
  const [editNoteContenu, setEditNoteContenu] = useState('');

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-10">
        <div className="glar-card p-8 text-center text-sm text-[var(--ink-soft)]">
          Chargement de la matière…
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-10">
        <div className="glar-card p-8 text-center space-y-4">
          <p className="font-semibold">Matière introuvable.</p>
          <button type="button" onClick={onBack} className="glar-btn glar-btn-primary">
            Retour à mon programme
          </button>
        </div>
      </div>
    );
  }

  const { matiere, documents, videos, notes } = data;
  const statutText = matiere.statut === 'A revoir' ? 'À revoir' : matiere.statut === 'Revisée' ? 'Révisée' : 'En cours';

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedFiles.length === 0) return;
    await uploadFiles(selectedFiles);
    setSelectedFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!noteTitre.trim() || !noteContenu.trim()) return;
    if (await addNote(noteTitre.trim(), noteContenu.trim())) {
      setNoteTitre('');
      setNoteContenu('');
    }
  };

  const handleEditNoteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingNote || !editNoteTitre.trim() || !editNoteContenu.trim()) return;
    if (await editNote(editingNote.id, editNoteTitre.trim(), editNoteContenu.trim())) {
      setEditingNote(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-8 pb-16 space-y-7">
      {/* Fil d'Ariane */}
      <nav aria-label="Fil d'Ariane" className="flex flex-wrap items-center gap-1.5 text-sm text-[var(--ink-soft)]">
        <button
          type="button"
          onClick={onBack}
          className="font-semibold text-[var(--brand)] hover:underline cursor-pointer"
        >
          Mon programme
        </button>
        <ChevronRight className="h-3.5 w-3.5 text-[var(--mute)]" />
        <span>{matiere.nom_semestre}</span>
        <ChevronRight className="h-3.5 w-3.5 text-[var(--mute)]" />
        <span>{matiere.nom_ue}</span>
      </nav>

      {/* En-tête matière */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[var(--ink)] break-words">
            {matiere.nom_matiere}
          </h1>
          <div className="flex flex-wrap items-center gap-3">
            <span className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-sm font-semibold ${statutToneClass(matiere.statut)}`}>
              <span className="h-2 w-2 rounded-full bg-current" />
              {statutText}
            </span>
            <select
              aria-label="Changer le statut de la matière"
              value={matiere.statut}
              onChange={(e) => updateStatut(e.target.value as MatiereStatut)}
              className="rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-sm font-medium text-[var(--ink)] cursor-pointer"
            >
              <option value="A revoir">Passer à : À revoir</option>
              <option value="En cours">Passer à : En cours</option>
              <option value="Revisée">Passer à : Révisée</option>
            </select>
          </div>
        </div>
      </div>

      {/* Supports de cours */}
      <section className="glar-card overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-6 py-4 border-b border-[var(--line)]">
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">Supports de cours</h2>
          <span className="text-sm text-[var(--ink-soft)] tabular-nums">
            {documents.length} fichier{documents.length > 1 ? 's' : ''}
          </span>
        </div>

        <div className="p-6 space-y-6">
          {documents.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#c3cfcc] py-8 px-4 text-center">
              <h3 className="font-display text-lg font-bold text-[var(--ink)]">Aucun support pour le moment</h3>
              <p className="mt-1 text-sm text-[var(--ink-soft)]">
                Ajoutez vos PDF, présentations ou fiches de TD ci-dessous.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--line-soft)]">
              {documents.map((doc) => (
                <li key={doc.id} className="flex flex-wrap items-center gap-3 sm:gap-4 py-3.5 first:pt-0 last:pb-0">
                  <span className={`grid place-items-center h-11 w-11 shrink-0 rounded-lg text-xs font-extrabold tracking-wide ${extClass(doc.ext)}`}>
                    {(doc.ext || 'DOC').toUpperCase()}
                  </span>
                  <div className="flex-1 min-w-[200px]">
                    <span className="block font-semibold text-[var(--ink)] break-words">
                      {doc.document_name}
                    </span>
                    <span className="block text-xs text-[var(--mute)] tabular-nums mt-0.5">
                      {formatBytes(doc.file_size)}
                      {doc.created_at ? ` · Ajouté le ${new Date(doc.created_at).toLocaleDateString('fr-FR')}` : ''}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {doc.ouvrable && (
                      <button
                        type="button"
                        onClick={() => openDocument(doc, false)}
                        className="glar-btn glar-btn-primary glar-btn-sm"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Voir
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openDocument(doc, true)}
                      className="glar-btn glar-btn-outline glar-btn-sm"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Télécharger
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Supprimer « ${doc.document_name} » ?`)) {
                          deleteDocument(doc.id);
                        }
                      }}
                      className="glar-btn glar-btn-danger glar-btn-sm"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <form
            onSubmit={handleUpload}
            className="rounded-xl border-2 border-dashed border-[#c3cfcc] bg-[var(--paper)]/40 p-4 space-y-2.5"
          >
            <p className="font-semibold text-[var(--ink)]">Ajouter des fichiers</p>
            <p className="text-sm text-[var(--mute)]">
              Formats acceptés : PDF, Word, Excel, PowerPoint, texte (max 25 Mo par fichier). Sélection multiple possible.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
                onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
                className="flex-1 min-w-[220px] text-sm text-[var(--ink-soft)] file:mr-3 file:rounded-lg file:border file:border-[var(--line)] file:bg-white file:px-3.5 file:py-2 file:font-semibold file:text-[var(--ink)] file:cursor-pointer"
              />
              <button
                type="submit"
                disabled={busy || selectedFiles.length === 0}
                className="glar-btn glar-btn-primary"
              >
                <Upload className="h-4 w-4" />
                {busy ? 'Envoi…' : 'Téléverser'}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Vidéos de la matière */}
      <section className="glar-card overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-6 py-4 border-b border-[var(--line)]">
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">Vidéos</h2>
          <span className="text-sm text-[var(--ink-soft)] tabular-nums">
            {videos.length} vidéo{videos.length > 1 ? 's' : ''}
          </span>
        </div>
        <div className="p-6">
          <VideoSection
            videos={videos}
            activePlayId={activeVideoId}
            onPlay={(id) => setActiveVideoId(id)}
            onAdd={addVideo}
            onRename={renameVideo}
            onDelete={deleteVideo}
            busy={busy}
            emptyTitle="Aucune vidéo enregistrée"
            emptyDesc="Collez un lien YouTube pour garder des cours vidéo ou tutoriels sous la main."
          />
        </div>
      </section>

      {/* Notes et résumés */}
      <section className="glar-card overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-6 py-4 border-b border-[var(--line)]">
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">Notes et résumés</h2>
          <span className="text-sm text-[var(--ink-soft)] tabular-nums">
            {notes.length} note{notes.length > 1 ? 's' : ''}
          </span>
        </div>

        <div className="p-6 space-y-6">
          {notes.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#c3cfcc] py-8 px-4 text-center">
              <h3 className="font-display text-lg font-bold text-[var(--ink)]">Aucune note pour le moment</h3>
              <p className="mt-1 text-sm text-[var(--ink-soft)]">
                Rédigez vos fiches de révision, points clés ou questions à revoir ci-dessous.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {notes.map((n) => (
                <article
                  key={n.id}
                  className="flex flex-col gap-3 rounded-xl border border-[var(--line)] bg-[#fbfcfc] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2.5 w-2.5 rounded-full bg-[var(--brand)] shrink-0" aria-hidden="true" />
                      <h3 className="font-display text-lg font-bold leading-snug text-[var(--ink)] break-words">
                        {n.titre}
                      </h3>
                    </div>
                    <span className="text-xs text-[var(--mute)] shrink-0 tabular-nums">
                      {n.created_at ? new Date(n.created_at).toLocaleDateString('fr-FR') : ''}
                    </span>
                  </div>

                  <p className="flex-1 text-sm text-[var(--ink-soft)] whitespace-pre-line break-words leading-relaxed">
                    {n.contenu}
                  </p>

                  <div className="flex justify-end gap-1 pt-2 border-t border-[var(--line-soft)]">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNote(n);
                        setEditNoteTitre(n.titre);
                        setEditNoteContenu(n.contenu);
                      }}
                      className="glar-btn glar-btn-ghost glar-btn-sm"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Modifier
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Supprimer la note « ${n.titre} » ?`)) {
                          deleteNote(n.id);
                        }
                      }}
                      className="glar-btn glar-btn-danger glar-btn-sm"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <form
            onSubmit={handleAddNote}
            className="rounded-xl border-2 border-dashed border-[#c3cfcc] bg-[var(--paper)]/40 p-5 space-y-4"
          >
            <p className="font-semibold text-[var(--ink)]">Nouvelle note</p>
            <div className="space-y-1.5">
              <label htmlFor="new-note-title" className="block text-sm font-semibold">
                Titre
              </label>
              <input
                id="new-note-title"
                type="text"
                required
                maxLength={150}
                className="glar-input"
                placeholder="ex : Résumé du chapitre 2"
                value={noteTitre}
                onChange={(e) => setNoteTitre(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="new-note-content" className="block text-sm font-semibold">
                Contenu
              </label>
              <textarea
                id="new-note-content"
                required
                maxLength={10000}
                className="glar-input"
                placeholder="Points essentiels, définitions, commandes…"
                value={noteContenu}
                onChange={(e) => setNoteContenu(e.target.value)}
              />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={busy} className="glar-btn glar-btn-primary">
                <Plus className="h-4 w-4" />
                Enregistrer la note
              </button>
            </div>
          </form>
        </div>
      </section>

      <Modal open={Boolean(editingNote)} onClose={() => setEditingNote(null)} title="Modifier la note" wide>
        <form onSubmit={handleEditNoteSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="edit-note-title" className="block text-sm font-semibold">
              Titre
            </label>
            <input
              id="edit-note-title"
              type="text"
              required
              maxLength={150}
              className="glar-input"
              value={editNoteTitre}
              onChange={(e) => setEditNoteTitre(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="edit-note-content" className="block text-sm font-semibold">
              Contenu
            </label>
            <textarea
              id="edit-note-content"
              required
              maxLength={10000}
              rows={7}
              className="glar-input"
              value={editNoteContenu}
              onChange={(e) => setEditNoteContenu(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingNote(null)} className="glar-btn glar-btn-ghost">
              Annuler
            </button>
            <button type="submit" disabled={busy} className="glar-btn glar-btn-primary">
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      <DocumentPreviewModal preview={preview} onClose={closePreview} />
    </div>
  );
}
