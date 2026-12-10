import { FormEvent, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Layers,
  Mail,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useCompteController } from '../../controllers/useCompteController';
import { api } from '../../models/apiClient';
import type { Portail, User } from '../../models/types';
import { portailThemeGradient } from '../components/PortailModal';

export function CompteView({
  user,
  portails,
  activePortail,
  onUserUpdated,
  onSwitchPortail,
  onOpenCreatePortail,
  onEditPortail,
  onDeletePortail,
  notify,
}: {
  user: User;
  portails: Portail[];
  activePortail: Portail | null;
  onUserUpdated: (user: User) => void;
  onSwitchPortail: (id: number) => void;
  onOpenCreatePortail: () => void;
  onEditPortail: (portail: Portail) => void;
  onDeletePortail: (id: number) => Promise<void>;
  notify: (kind: 'success' | 'error', text: string) => void;
}) {
  const { busy, recoveryCode, changePassword, regenerateRecovery } = useCompteController(notify);

  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [recoveryPwd, setRecoveryPwd] = useState('');

  // Email change + OTP verification
  const [emailInput, setEmailInput] = useState(user.email || '');
  const [emailPassword, setEmailPassword] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [emailDelivery, setEmailDelivery] = useState<'smtp' | 'preview'>('smtp');
  const [previewCode, setPreviewCode] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);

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

  const handleRequestEmailChange = async (e: FormEvent) => {
    e.preventDefault();
    setEmailBusy(true);
    try {
      const res = await api.requestEmailChange({
        currentPassword: emailPassword,
        email: emailInput.trim(),
      });
      setPendingEmail(res.email);
      setEmailDelivery(res.emailDelivery);
      setPreviewCode(res.previewCode || '');
      setEmailOtp('');
      setEmailPassword('');
      notify('success', res.message);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setEmailBusy(false);
    }
  };

  const handleVerifyEmailChange = async (e: FormEvent) => {
    e.preventDefault();
    setEmailBusy(true);
    try {
      const res = await api.verifyEmailChange({
        email: pendingEmail,
        code: emailOtp.trim(),
      });
      onUserUpdated(res.user);
      setPendingEmail('');
      setEmailOtp('');
      setPreviewCode('');
      notify('success', res.message);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setEmailBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[920px] px-4 sm:px-6 py-6 sm:py-8 pb-12 sm:pb-16 space-y-6">
      <section className="glar-hero-surface bm-hero-panel text-white p-5 sm:p-8 flex flex-wrap items-center justify-between gap-5 sm:gap-6">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          <span className="bm-pillar-crest grid h-12 w-12 sm:h-14 sm:w-14 shrink-0 place-items-center rounded-2xl text-[var(--gold)]">
            <UserIcon className="h-6 w-6 sm:h-7 sm:w-7" />
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
              Mon compte
            </h1>
            <p className="mt-1 text-sm text-[#cde2dc] break-words">
              Connecté en tant que <strong className="text-white">{user.username}</strong> ·{' '}
              <span className="text-[var(--gold)] font-semibold">
                {user.role === 'admin' ? 'Administrateur' : 'Étudiant'}
              </span>
            </p>
          </div>
        </div>

        <div className="w-full sm:w-auto flex items-center justify-between sm:justify-start gap-6 tabular-nums pt-3 sm:pt-0 border-t sm:border-t-0 sm:border-l border-white/15 sm:pl-6">
          <div>
            <div className="font-display text-2xl font-bold leading-none text-[var(--gold)]">
              {portails.length}
            </div>
            <div className="mt-1 text-[11px] uppercase tracking-wider text-[#9fc4bb] font-semibold">
              Portail{portails.length > 1 ? 's' : ''}
            </div>
          </div>
          <div>
            <div className="font-display text-sm font-bold leading-none text-white">
              {user.email_verified ? 'E-mail vérifié' : 'À vérifier'}
            </div>
            <div className="mt-1 text-[11px] uppercase tracking-wider text-[#9fc4bb] font-semibold">
              Statut
            </div>
          </div>
        </div>
      </section>

      {/* Mes Portails */}
      <section className="bm-section-card">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[var(--line)]">
          <div className="flex items-center gap-3">
            <span className="bm-pillar-crest grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--gold)]">
              <Layers className="h-4 w-4" />
            </span>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--ink)]">
              Mes Portails ({portails.length})
            </h2>
          </div>

          <button type="button" onClick={onOpenCreatePortail} className="glar-btn glar-btn-primary glar-btn-sm w-full sm:w-auto">
            <Plus className="h-4 w-4" />
            Créer mon propre Portail
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-3">
          <p className="text-sm text-[var(--ink-soft)]">
            En plus de <strong className="text-[var(--ink)]">GLAR Portail</strong>, créez et gérez vos propres portails pour organiser d&apos;autres formations, concours ou projets.
          </p>

          <div className="divide-y divide-[var(--line-soft)] rounded-xl border border-[var(--line)] bg-white overflow-hidden">
            {portails.map((p) => {
              const isActive = activePortail?.id === p.id;
              return (
                <div
                  key={p.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 ${
                    isActive ? 'bg-[var(--brand-tint)]/35' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`grid place-items-center h-10 w-10 rounded-xl bg-gradient-to-br ${portailThemeGradient(
                        p.theme_couleur
                      )} text-white font-display font-bold text-xs shrink-0`}
                    >
                      {p.code_badge}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-bold text-[var(--ink)] break-words">{p.nom}</span>
                        {p.is_default && (
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--brand)]">
                            Principal
                          </span>
                        )}
                        {isActive && (
                          <span className="text-[11px] font-semibold text-[var(--vert-ink)]">
                            · Actif
                          </span>
                        )}
                      </div>
                      <span className="block text-xs text-[var(--ink-soft)] truncate">
                        {p.sous_titre || 'Portail personnalisé'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onSwitchPortail(p.id)}
                        className="glar-btn glar-btn-outline glar-btn-sm"
                      >
                        Ouvrir
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEditPortail(p)}
                      className="glar-btn glar-btn-ghost glar-btn-sm"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Modifier
                    </button>
                    {!p.is_default && (
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Supprimer le portail « ${p.nom} » ainsi que tous ses semestres, cours, vidéos et données de soutenance ?`
                            )
                          ) {
                            onDeletePortail(p.id).catch((err) => notify('error', (err as Error).message));
                          }
                        }}
                        className="glar-btn glar-btn-danger glar-btn-sm"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Supprimer
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Adresse e-mail & vérification */}
      <section className="bm-section-card">
        <div className="flex items-center gap-3 px-4 sm:px-6 py-4 border-b border-[var(--line)]">
          <span className="bm-pillar-crest grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--gold)]">
            <Mail className="h-4 w-4" />
          </span>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--ink)]">Adresse e-mail vérifiée</h2>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-[var(--ink-soft)]">Adresse actuelle :</span>
            <strong className="text-[var(--ink)]">{user.email || 'Aucune adresse associée'}</strong>
            {user.email && (
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                  user.email_verified
                    ? 'bg-[var(--vert-tint)] text-[var(--vert-ink)]'
                    : 'bg-[var(--ambre-tint)] text-[var(--ambre-ink)]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {user.email_verified ? 'Vérifiée' : 'En attente'}
              </span>
            )}
          </div>

          {!pendingEmail ? (
            <form onSubmit={handleRequestEmailChange} className="max-w-md space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="acc-new-email" className="block text-sm font-semibold">
                  {user.email ? 'Nouvelle adresse e-mail' : 'Associer une adresse e-mail'}
                </label>
                <input
                  id="acc-new-email"
                  type="email"
                  required
                  autoComplete="email"
                  className="glar-input"
                  placeholder="ex : etudiant@gmail.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="acc-email-pwd" className="block text-sm font-semibold">
                  Mot de passe actuel
                </label>
                <input
                  id="acc-email-pwd"
                  type="password"
                  required
                  autoComplete="current-password"
                  className="glar-input"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                />
              </div>

              <button type="submit" disabled={emailBusy} className="glar-btn glar-btn-outline">
                {emailBusy ? 'Envoi…' : 'Envoyer un code de vérification'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyEmailChange} className="max-w-md space-y-3.5">
              <p className="text-sm text-[var(--ink-soft)]">
                Entrez le code à 6 chiffres envoyé à <strong className="text-[var(--ink)]">{pendingEmail}</strong>.
              </p>

              {emailDelivery === 'preview' && previewCode && (
                <div className="rounded-xl border border-dashed border-[var(--brand)] bg-[var(--brand-tint)]/70 p-3 text-xs">
                  <span className="block font-semibold text-[var(--brand-deep)]">
                    Code de vérification (mode local sans SMTP) :
                  </span>
                  <span className="mt-1 inline-block font-mono-num text-lg font-bold tracking-[0.2em] text-[var(--ink)] select-all">
                    {previewCode}
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="acc-email-otp" className="block text-sm font-semibold">
                  Code à 6 chiffres
                </label>
                <input
                  id="acc-email-otp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  className="glar-input font-mono-num text-center text-xl tracking-[0.35em]"
                  placeholder="000000"
                  value={emailOtp}
                  onChange={(e) => setEmailOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={emailBusy || emailOtp.length < 6} className="glar-btn glar-btn-primary">
                  Valider cette adresse
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingEmail('');
                    setEmailOtp('');
                    setPreviewCode('');
                  }}
                  className="glar-btn glar-btn-ghost"
                >
                  Annuler
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Mot de passe */}
      <section className="bm-section-card">
        <div className="flex items-center gap-3 px-4 sm:px-6 py-4 border-b border-[var(--line)]">
          <span className="bm-pillar-crest grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--gold)]">
            <KeyRound className="h-4 w-4" />
          </span>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--ink)]">Changer de mot de passe</h2>
        </div>

        <form onSubmit={handlePasswordSubmit} className="p-4 sm:p-6 max-w-md space-y-4">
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
      <section className="bm-section-card">
        <div className="flex items-center gap-3 px-4 sm:px-6 py-4 border-b border-[var(--line)]">
          <span className="bm-pillar-crest grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--gold)]">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--ink)]">Code de récupération</h2>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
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
