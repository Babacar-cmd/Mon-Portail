import { FormEvent, useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { useCompteController } from '../../controllers/useCompteController';
import type { User } from '../../models/types';

export function CompteView({
  user,
  notify,
}: {
  user: User;
  notify: (kind: 'success' | 'error', text: string) => void;
}) {
  const { busy, recoveryCode, changePassword, regenerateRecovery } = useCompteController(notify);

  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [recoveryPwd, setRecoveryPwd] = useState('');

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (await changePassword(currentPwd, newPwd, confirmPwd)) {
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
    }
  };

  const handleRecoverySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (await regenerateRecovery(recoveryPwd)) {
      setRecoveryPwd('');
    }
  };

  return (
    <div className="mx-auto max-w-[920px] px-4 sm:px-6 py-8 pb-16 space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)]">
          Mon compte
        </h1>
        <p className="mt-1.5 text-[var(--ink-soft)]">
          Connecté en tant que <strong className="text-[var(--ink)]">{user.username}</strong>{' '}
          ({user.role === 'admin' ? 'Administrateur' : 'Étudiant'}).
        </p>
      </div>

      {/* Mot de passe */}
      <section className="glar-card overflow-hidden">
        <div className="flex items-center gap-2.5 px-6 py-4 border-b border-[var(--line)]">
          <KeyRound className="h-5 w-5 text-[var(--brand)]" />
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">Changer de mot de passe</h2>
        </div>

        <form onSubmit={handlePasswordSubmit} className="p-6 max-w-md space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="acc-current-pwd" className="block text-sm font-semibold">
              Mot de passe actuel
            </label>
            <input
              id="acc-current-pwd"
              type="password"
              required
              autoComplete="current-password"
              className="glar-input"
              value={currentPwd}
              onChange={(e) => setCurrentPwd(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="acc-new-pwd" className="block text-sm font-semibold">
              Nouveau mot de passe
            </label>
            <input
              id="acc-new-pwd"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              className="glar-input"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
            />
            <p className="text-xs text-[var(--mute)]">
              8 caractères minimum, avec au moins une lettre et un chiffre.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="acc-confirm-pwd" className="block text-sm font-semibold">
              Confirmer le nouveau mot de passe
            </label>
            <input
              id="acc-confirm-pwd"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              className="glar-input"
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
            />
          </div>

          <button type="submit" disabled={busy} className="glar-btn glar-btn-primary">
            Mettre à jour le mot de passe
          </button>
        </form>
      </section>

      {/* Code de récupération */}
      <section className="glar-card overflow-hidden">
        <div className="flex items-center gap-2.5 px-6 py-4 border-b border-[var(--line)]">
          <ShieldCheck className="h-5 w-5 text-[var(--brand)]" />
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">Code de récupération</h2>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-[var(--ink-soft)] max-w-[58ch]">
            {user.has_recovery_code
              ? 'Un code de récupération est déjà actif pour votre compte. Générer un nouveau code remplacera immédiatement l’ancien.'
              : 'Aucun code de récupération actif. Générez-en un pour pouvoir récupérer votre compte en cas d’oubli du mot de passe.'}
          </p>

          {recoveryCode && (
            <div
              role="status"
              className="max-w-md rounded-xl border border-dashed border-[var(--ambre)] bg-[var(--ambre-tint)] p-4"
            >
              <p className="font-bold text-[var(--ink)]">Votre nouveau code de récupération</p>
              <p className="my-1.5 font-mono-num font-bold text-xl tracking-wider text-[var(--ink)] select-all break-all">
                {recoveryCode}
              </p>
              <p className="text-xs text-[var(--ambre-ink)]">
                Notez-le dans un endroit sûr. Il ne sera plus affiché après fermeture de cette page.
              </p>
            </div>
          )}

          <form onSubmit={handleRecoverySubmit} className="max-w-md space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="acc-rec-pwd" className="block text-sm font-semibold">
                Confirmez avec votre mot de passe actuel
              </label>
              <input
                id="acc-rec-pwd"
                type="password"
                required
                autoComplete="current-password"
                className="glar-input"
                value={recoveryPwd}
                onChange={(e) => setRecoveryPwd(e.target.value)}
              />
            </div>

            <button type="submit" disabled={busy} className="glar-btn glar-btn-outline">
              {user.has_recovery_code ? 'Générer un nouveau code' : 'Générer mon code de récupération'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
