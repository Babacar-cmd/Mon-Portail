import { useCallback, useEffect, useState } from 'react';
import { api } from '../models/apiClient';
import type { SoutenanceData } from '../models/types';

export function useSoutenanceController(notify: (kind: 'success' | 'error', text: string) => void) {
  const [data, setData] = useState<SoutenanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSoutenance();
      setData(res);
    } catch (err) {
      notify('error', (err as Error).message || 'Impossible de charger la soutenance.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const saveInfos = useCallback(
    async (payload: {
      titre: string;
      date_soutenance: string;
      lieu: string;
      jury: string;
      duree_min: string;
    }) => {
      setBusy(true);
      try {
        const res = await api.saveSoutenanceInfos(payload);
        setData(res);
        notify('success', res.message || 'Informations enregistrées.');
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [notify]
  );

  const addPlan = useCallback(
    async (titre: string, minutes: number) => {
      setBusy(true);
      try {
        const res = await api.addSoutenancePlan(titre, minutes);
        setData(res);
        return true;
      } catch (err) {
        notify('error', (err as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [notify]
  );

  const seedPlan = useCallback(async () => {
    setBusy(true);
    try {
      const res = await api.seedSoutenancePlan();
      setData(res);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setBusy(false);
    }
  }, [notify]);

  const deletePlan = useCallback(
    async (id: number) => {
      try {
        const res = await api.deleteSoutenancePlan(id);
        setData(res);
      } catch (err) {
        notify('error', (err as Error).message);
      }
    },
    [notify]
  );

  const addQuestion = useCallback(
    async (question: string, reponse: string) => {
      setBusy(true);
      try {
        const res = await api.addSoutenanceQuestion(question, reponse);
        setData(res);
        return true;
      } catch (err) {
        notify('error', (err as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [notify]
  );

  const editQuestion = useCallback(
    async (id: number, question: string, reponse: string) => {
      setBusy(true);
      try {
        const res = await api.editSoutenanceQuestion(id, question, reponse);
        setData(res);
        notify('success', res.message || 'Question modifiée.');
        return true;
      } catch (err) {
        notify('error', (err as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [notify]
  );

  const deleteQuestion = useCallback(
    async (id: number) => {
      try {
        const res = await api.deleteSoutenanceQuestion(id);
        setData(res);
      } catch (err) {
        notify('error', (err as Error).message);
      }
    },
    [notify]
  );

  const addTache = useCallback(
    async (texte: string) => {
      setBusy(true);
      try {
        const res = await api.addSoutenanceTache(texte);
        setData(res);
        return true;
      } catch (err) {
        notify('error', (err as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [notify]
  );

  const toggleTache = useCallback(
    async (id: number, fait: boolean) => {
      try {
        const res = await api.toggleSoutenanceTache(id, fait);
        setData(res);
      } catch (err) {
        notify('error', (err as Error).message);
      }
    },
    [notify]
  );

  const seedTaches = useCallback(async () => {
    setBusy(true);
    try {
      const res = await api.seedSoutenanceTaches();
      setData(res);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setBusy(false);
    }
  }, [notify]);

  const deleteTache = useCallback(
    async (id: number) => {
      try {
        const res = await api.deleteSoutenanceTache(id);
        setData(res);
      } catch (err) {
        notify('error', (err as Error).message);
      }
    },
    [notify]
  );

  return {
    data,
    loading,
    busy,
    saveInfos,
    addPlan,
    seedPlan,
    deletePlan,
    addQuestion,
    editQuestion,
    deleteQuestion,
    addTache,
    toggleTache,
    seedTaches,
    deleteTache,
  };
}
