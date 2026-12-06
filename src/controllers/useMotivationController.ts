import { useCallback, useEffect, useState } from 'react';
import { api } from '../models/apiClient';
import type { VideoItem } from '../models/types';

export function useMotivationController(notify: (kind: 'success' | 'error', text: string) => void) {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listMotivationVideos();
      setVideos(res.videos);
    } catch (err) {
      notify('error', (err as Error).message || 'Impossible de charger vos vidéos.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const addVideo = useCallback(
    async (videoUrl: string, videoTitre: string) => {
      setBusy(true);
      try {
        const res = await api.addVideo({ matiere_id: null, video_url: videoUrl, video_titre: videoTitre });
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
    [load, notify]
  );

  const renameVideo = useCallback(
    async (id: number, videoTitre: string) => {
      setBusy(true);
      try {
        const res = await api.renameVideo(id, videoTitre);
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
    async (id: number) => {
      setBusy(true);
      try {
        await api.deleteVideo(id);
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

  return {
    videos,
    loading,
    busy,
    addVideo,
    renameVideo,
    deleteVideo,
  };
}
