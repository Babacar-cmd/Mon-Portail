import { useCallback, useEffect, useState } from 'react';
import { api } from '../models/apiClient';
import type { DocumentItem, DocumentPreviewData, MatiereDetailData, MatiereStatut } from '../models/types';

export type PreviewDocState = DocumentPreviewData;

export function useMatiereController(
  matiereId: number,
  notify: (kind: 'success' | 'error', text: string) => void
) {
  const [data, setData] = useState<MatiereDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<PreviewDocState | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getMatiereDetail(matiereId);
      setData(res);
    } catch (err) {
      notify('error', (err as Error).message || 'Matière introuvable.');
    } finally {
      setLoading(false);
    }
  }, [matiereId, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const closePreview = useCallback(() => {
    setPreview((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      setPreview((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return null;
      });
    };
  }, []);

  const updateStatut = useCallback(
    async (statut: MatiereStatut) => {
      try {
        await api.updateMatiereStatut(matiereId, statut);
        setData((prev) => (prev ? { ...prev, matiere: { ...prev.matiere, statut } } : prev));
        notify('success', 'Statut mis à jour.');
      } catch (err) {
        notify('error', (err as Error).message);
      }
    },
    [matiereId, notify]
  );

  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setBusy(true);
      try {
        const res = await api.uploadDocumentsSequential(matiereId, files);
        if (res.ajoutes > 0) {
          notify(
            'success',
            res.ajoutes > 1 ? `${res.ajoutes} fichiers ajoutés.` : 'Fichier ajouté avec succès.'
          );
        }
        if (res.refuses.length > 0) {
          notify('error', res.refuses.join(' | '));
        }
        await load();
      } finally {
        setBusy(false);
      }
    },
    [matiereId, load, notify]
  );

  const openDocument = useCallback(
    async (doc: DocumentItem, download = false) => {
      try {
        if (download || !doc.ouvrable) {
          const fetched = await api.fetchDocumentBlob(doc.id, true);
          const a = document.createElement('a');
          a.href = fetched.blobUrl;
          a.download = doc.document_name;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(fetched.blobUrl), 5000);
          return;
        }
        const previewData = await api.fetchDocumentPreview(doc);
        setPreview((prev) => {
          if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
          return previewData;
        });
      } catch (err) {
        notify('error', (err as Error).message || 'Impossible de charger le fichier.');
      }
    },
    [notify]
  );

  const deleteDocument = useCallback(
    async (docId: number) => {
      setBusy(true);
      try {
        await api.deleteDocument(matiereId, docId);
        notify('success', 'Fichier supprimé.');
        await load();
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [matiereId, load, notify]
  );

  const addVideo = useCallback(
    async (videoUrl: string, videoTitre: string) => {
      setBusy(true);
      try {
        const res = await api.addVideo({ matiere_id: matiereId, video_url: videoUrl, video_titre: videoTitre });
        notify('success', res.message || 'Vidéo ajoutée.');
        await load();
        return true;
      } catch (err) {
        notify('error', (err as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [matiereId, load, notify]
  );

  const renameVideo = useCallback(
    async (videoId: number, videoTitre: string) => {
      setBusy(true);
      try {
        const res = await api.renameVideo(videoId, videoTitre);
        notify('success', res.message || 'Titre modifié.');
        await load();
        return true;
      } catch (err) {
        notify('error', (err as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [load, notify]
  );

  const deleteVideo = useCallback(
    async (videoId: number) => {
      setBusy(true);
      try {
        await api.deleteVideo(videoId);
        notify('success', 'Vidéo supprimée.');
        await load();
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [load, notify]
  );

  const addNote = useCallback(
    async (titre: string, contenu: string) => {
      setBusy(true);
      try {
        await api.addNote(matiereId, titre, contenu);
        notify('success', 'Note enregistrée.');
        await load();
        return true;
      } catch (err) {
        notify('error', (err as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [matiereId, load, notify]
  );

  const editNote = useCallback(
    async (noteId: number, titre: string, contenu: string) => {
      setBusy(true);
      try {
        await api.editNote(matiereId, noteId, titre, contenu);
        notify('success', 'Note modifiée.');
        await load();
        return true;
      } catch (err) {
        notify('error', (err as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [matiereId, load, notify]
  );

  const deleteNote = useCallback(
    async (noteId: number) => {
      setBusy(true);
      try {
        await api.deleteNote(matiereId, noteId);
        notify('success', 'Note supprimée.');
        await load();
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [matiereId, load, notify]
  );

  return {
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
  };
}
