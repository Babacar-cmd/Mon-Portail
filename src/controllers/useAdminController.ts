import { useCallback, useEffect, useState } from 'react';
import { api } from '../models/apiClient';
import type { AdminOverviewData, DocumentItem, DocumentPreviewData, SupervisedUserDetail } from '../models/types';

export type AdminPreviewState = DocumentPreviewData;

export function useAdminController(notify: (kind: 'success' | 'error', text: string) => void) {
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [inspected, setInspected] = useState<SupervisedUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [generatedRecovery, setGeneratedRecovery] = useState<{ username: string; code: string } | null>(null);
  const [preview, setPreview] = useState<AdminPreviewState | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getAdminOverview();
      setOverview(data);
    } catch (err) {
      notify('error', (err as Error).message || 'Impossible de charger la supervision.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const inspectUser = useCallback(
    async (userId: number) => {
      setSelectedUserId(userId);
      setInspectLoading(true);
      try {
        const detail = await api.inspectUserSpace(userId);
        setInspected(detail);
      } catch (err) {
        notify('error', (err as Error).message || "Impossible d'inspecter cet espace.");
      } finally {
        setInspectLoading(false);
      }
    },
    [notify]
  );

  const manageUser = useCallback(
    async (
      userId: number,
      payload: {
        action:
          | 'toggle_active'
          | 'verify_email'
          | 'set_role'
          | 'reset_recovery'
          | 'set_password'
          | 'seed_starter'
          | 'delete_user';
        role?: 'admin' | 'user';
        newPassword?: string;
      },
      username?: string
    ) => {
      setBusy(true);
      try {
        const res = await api.manageUser(userId, payload);
        notify('success', res.message);
        if (res.recoveryCode && username) {
          setGeneratedRecovery({ username, code: res.recoveryCode });
        }
        await loadOverview();
        if (payload.action === 'delete_user') {
          if (selectedUserId === userId) {
            setSelectedUserId(null);
            setInspected(null);
          }
        } else if (selectedUserId === userId) {
          await inspectUser(userId);
        }
        return true;
      } catch (err) {
        notify('error', (err as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [inspectUser, loadOverview, notify, selectedUserId]
  );

  const deleteContent = useCallback(
    async (
      userId: number,
      kind: 'portail' | 'document' | 'note' | 'video' | 'semestre' | 'ue' | 'matiere',
      itemId: number
    ) => {
      setBusy(true);
      try {
        const res = await api.adminDeleteContent(userId, kind, itemId);
        notify('success', res.message);
        await loadOverview();
        if (selectedUserId === userId) {
          await inspectUser(userId);
        }
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [inspectUser, loadOverview, notify, selectedUserId]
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
        notify('error', (err as Error).message);
      }
    },
    [notify]
  );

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

  return {
    overview,
    selectedUserId,
    inspected,
    loading,
    inspectLoading,
    busy,
    generatedRecovery,
    setGeneratedRecovery,
    preview,
    closePreview,
    openDocument,
    reload: loadOverview,
    inspectUser,
    manageUser,
    deleteContent,
  };
}
