import { useCallback, useEffect, useState } from 'react';
import { api, setAuthToken } from '../models/apiClient';
import type { User } from '../models/types';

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

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setInstalled(data.installed);
      setUser(data.user);
    } catch {
      // ignore initial offline bootstrap error
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  const completeSession = useCallback((nextUser: User, token: string, starterView: ActiveView = 'programme') => {
    setAuthToken(token);
    setInstalled(true);
    setUser(nextUser);
    setActiveView(starterView);
    setSelectedMatiereId(null);
  }, []);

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
    setUser(null);
    setActiveView('programme');
    setSelectedMatiereId(null);
  }, []);

  return {
    booting,
    installed,
    user,
    activeView,
    selectedMatiereId,
    toast,
    setToast,
    notify,
    refreshBootstrap,
    completeSession,
    openMatiere,
    navigate,
    logout,
  };
}
