import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, setActivePortailId as setApiPortailId, setAuthToken } from '../models/apiClient';
import type { Portail, PortailTheme, User } from '../models/types';

export type ActiveView = 'programme' | 'matiere' | 'motivation' | 'soutenance' | 'compte' | 'admin';

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

export function useAppController() {
  const [booting, setBooting] = useState(true);
  const [installed, setInstalled] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [portails, setPortails] = useState<Portail[]>([]);
  const [activePortailId, setActivePortailId] = useState<number | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>('programme');
  const [selectedMatiereId, setSelectedMatiereId] = useState<number | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback((kind: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const syncPortails = useCallback((nextPortails: Portail[], preferId?: number | null) => {
    setPortails(nextPortails);
    if (nextPortails.length === 0) {
      setActivePortailId(null);
      setApiPortailId(null);
      return;
    }
    const target =
      (preferId ? nextPortails.find((p) => p.id === preferId) : undefined) ||
      nextPortails.find((p) => p.is_default) ||
      nextPortails[0];
    setActivePortailId(target.id);
    setApiPortailId(target.id);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setInstalled(data.installed);
      setUser(data.user);
      syncPortails(data.portails || [], activePortailId);
    } catch {
      // ignore initial offline bootstrap error
    } finally {
      setBooting(false);
    }
  }, [activePortailId, syncPortails]);

  useEffect(() => {
    refreshBootstrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activePortail = useMemo(
    () => portails.find((p) => p.id === activePortailId) || portails[0] || null,
    [portails, activePortailId]
  );

  const completeSession = useCallback(
    (
      nextUser: User,
      token: string,
      starterView: ActiveView = 'programme',
      initialPortails: Portail[] = []
    ) => {
      setAuthToken(token);
      setInstalled(true);
      setUser(nextUser);
      if (initialPortails.length > 0) {
        syncPortails(initialPortails);
      } else {
        api
          .listPortails()
          .then((res) => syncPortails(res.portails || []))
          .catch(() => {});
      }
      setActiveView(starterView);
      setSelectedMatiereId(null);
    },
    [syncPortails]
  );

  const switchPortail = useCallback(
    (portailId: number) => {
      const found = portails.find((p) => p.id === portailId);
      if (!found) return;
      setActivePortailId(found.id);
      setApiPortailId(found.id);
      if (activeView === 'matiere') {
        setActiveView('programme');
        setSelectedMatiereId(null);
      }
      notify('success', `Portail actif : ${found.nom}`);
    },
    [activeView, notify, portails]
  );

  const createPortail = useCallback(
    async (payload: {
      nom: string;
      sous_titre: string;
      code_badge: string;
      theme_couleur: PortailTheme;
      seedStarter: boolean;
    }) => {
      const res = await api.createPortail(payload);
      const nextList = res.portails || [];
      const createdId = res.portail?.id || null;
      syncPortails(nextList, createdId);
      setActiveView('programme');
      setSelectedMatiereId(null);
      notify('success', res.message || 'Nouveau portail créé !');
      return res.portail;
    },
    [notify, syncPortails]
  );

  const updatePortail = useCallback(
    async (
      id: number,
      payload: {
        nom: string;
        sous_titre: string;
        code_badge: string;
        theme_couleur: PortailTheme;
      }
    ) => {
      const res = await api.updatePortail(id, payload);
      syncPortails(res.portails || [], activePortailId);
      notify('success', res.message || 'Portail mis à jour.');
      return res.portail;
    },
    [activePortailId, notify, syncPortails]
  );

  const deletePortail = useCallback(
    async (id: number) => {
      const res = await api.deletePortail(id);
      const fallbackId = activePortailId === id ? null : activePortailId;
      syncPortails(res.portails || [], fallbackId);
      if (activePortailId === id) {
        setActiveView('programme');
        setSelectedMatiereId(null);
      }
      notify('success', res.message || 'Portail supprimé.');
    },
    [activePortailId, notify, syncPortails]
  );

  const openMatiere = useCallback((matiereId: number) => {
    setSelectedMatiereId(matiereId);
    setActiveView('matiere');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigate = useCallback(
    (view: ActiveView) => {
      if (view === 'admin' && user?.role !== 'admin') return;
      if (view !== 'matiere') setSelectedMatiereId(null);
      setActiveView(view);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [user?.role]
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // clear locally anyway
    }
    setAuthToken(null);
    setApiPortailId(null);
    setUser(null);
    setPortails([]);
    setActivePortailId(null);
    setActiveView('programme');
    setSelectedMatiereId(null);
  }, []);

  return {
    booting,
    installed,
    user,
    setUser,
    portails,
    activePortail,
    activeView,
    selectedMatiereId,
    toast,
    setToast,
    notify,
    refreshBootstrap,
    completeSession,
    switchPortail,
    createPortail,
    updatePortail,
    deletePortail,
    openMatiere,
    navigate,
    logout,
  };
}
