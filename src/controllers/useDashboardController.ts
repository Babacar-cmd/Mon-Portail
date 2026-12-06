import { useCallback, useEffect, useState } from 'react';
import { api } from '../models/apiClient';
import type { MatiereStatut, ProgrammeData } from '../models/types';

export function useDashboardController(notify: (kind: 'success' | 'error', text: string) => void) {
  const [data, setData] = useState<ProgrammeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getProgramme();
      setData(res);
    } catch (err) {
      notify('error', (err as Error).message || 'Impossible de charger votre programme.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const importStarter = useCallback(async () => {
    setBusy(true);
    try {
      const res = await api.importStarter();
      setData(res);
      notify('success', 'Programme Licence 3 GLAR importé avec vos supports de cours.');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setBusy(false);
    }
  }, [notify]);

  const addSemestre = useCallback(
    async (nom: string) => {
      setBusy(true);
      try {
        const res = await api.addSemestre(nom);
        setData(res);
        notify('success', 'Semestre ajouté.');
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

  const addUe = useCallback(
    async (semestreId: number, nom: string) => {
      setBusy(true);
      try {
        const res = await api.addUe(semestreId, nom);
        setData(res);
        notify('success', 'UE ajoutée.');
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

  const addMatiere = useCallback(
    async (ueId: number, nom: string) => {
      setBusy(true);
      try {
        const res = await api.addMatiere(ueId, nom);
        setData(res);
        notify('success', 'Matière ajoutée.');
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

  const renameItem = useCallback(
    async (type: 'semestre' | 'ue' | 'matiere', id: number, nom: string) => {
      setBusy(true);
      try {
        const res = await api.renameProgrammeItem(type, id, nom);
        setData(res);
        notify('success', 'Nom mis à jour.');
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

  const updateStatut = useCallback(
    async (matiereId: number, statut: MatiereStatut) => {
      try {
        const res = await api.updateMatiereStatut(matiereId, statut);
        setData(res);
      } catch (err) {
        notify('error', (err as Error).message);
      }
    },
    [notify]
  );

  const deleteSemestre = useCallback(
    async (id: number) => {
      setBusy(true);
      try {
        const res = await api.deleteSemestre(id);
        setData(res);
        notify('success', 'Semestre supprimé.');
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [notify]
  );

  const deleteUe = useCallback(
    async (id: number) => {
      setBusy(true);
      try {
        const res = await api.deleteUe(id);
        setData(res);
        notify('success', 'UE supprimée.');
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [notify]
  );

  const deleteMatiere = useCallback(
    async (id: number) => {
      setBusy(true);
      try {
        const res = await api.deleteMatiere(id);
        setData(res);
        notify('success', 'Matière supprimée.');
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [notify]
  );

  return {
    data,
    loading,
    busy,
    reload: load,
    importStarter,
    addSemestre,
    addUe,
    addMatiere,
    renameItem,
    updateStatut,
    deleteSemestre,
    deleteUe,
    deleteMatiere,
  };
}
