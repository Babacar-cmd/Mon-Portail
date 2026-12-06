import { useCallback, useState } from 'react';
import { api, setAuthToken } from '../models/apiClient';

export function useCompteController(notify: (kind: 'success' | 'error', text: string) => void) {
  const [busy, setBusy] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string, newPasswordConfirm: string) => {
      setBusy(true);
      try {
        const res = await api.changePassword({ currentPassword, newPassword, newPasswordConfirm });
        if (res.token) setAuthToken(res.token);
        notify('success', res.message || 'Votre mot de passe a été modifié.');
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

  const regenerateRecovery = useCallback(
    async (currentPassword: string) => {
      setBusy(true);
      try {
        const res = await api.regenerateRecovery(currentPassword);
        setRecoveryCode(res.recoveryCode);
        notify('success', 'Nouveau code de récupération généré.');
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

  return {
    busy,
    recoveryCode,
    changePassword,
    regenerateRecovery,
  };
}
