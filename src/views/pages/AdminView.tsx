import { FormEvent, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  KeyRound,
  MailCheck,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useAdminController } from '../../controllers/useAdminController';
import type { User } from '../../models/types';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import { Modal } from '../components/Modal';
import { portailThemeGradient } from '../components/PortailModal';
import { formatBytes, statutToneClass, TricolorBar } from '../components/TricolorBar';

type InspectTab = 'portails' | 'programme' | 'documents' | 'notes' | 'videos' | 'soutenance';

export function AdminView({
  currentUser,
  notify,
}: {
  currentUser: User;
  notify: (kind: 'success' | 'error', text: string) => void;
}) {
  const {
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
    reload,
    inspectUser,
    manageUser,
    deleteContent,
  } = useAdminController(notify);

  const [search, setSearch] = useState('');
  const [inspectTab, setInspectTab] = useState<InspectTab>('programme');
  const [resetPwdTarget, setResetPwdTarget] = useState<{ id: number; username: string } | null>(null);
  const [newUserPassword, setNewUserPassword] = useState('');

  if (loading && !overview) {
    return (
      <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-10">
        <div className="glar-card p-8 text-center text-sm text-[var(--ink-soft)]">
          Chargement du centre de supervision…
        </div>
      </div>
    );
  }

  const totals = overview?.globalTotals;
  const q = search.trim().toLowerCase();
  const users = (overview?.users || []).filter(
    (u) =>
      u.username.toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q)
  );

  const handleResetPwdSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetPwdTarget || !newUserPassword.trim()) return;
    const ok = await manageUser(
      resetPwdTarget.id,
      { action: 'set_password', newPassword: newUserPassword.trim() },
      resetPwdTarget.username
    );
    if (ok) {
      setResetPwdTarget(null);
      setNewUserPassword('');
    }
  };

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-6 sm:py-8 pb-12 sm:pb-16 space-y-7">
      <section className="glar-hero-surface bm-hero-panel text-white p-5 sm:p-8 flex flex-wrap items-center justify-between gap-5 sm:gap-6">
        <div className="flex items-start gap-3.5 sm:gap-4 max-w-[62ch]">
          <span className="bm-pillar-crest grid h-11 w-11 sm:h-12 sm:w-12 shrink-0 place-items-center rounded-xl text-[var(--gold)]">
            <ShieldCheck className="h-5 w-5 sm:h-6 sm:w-6" />
          </span>
          <div>
            <span className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--gold)]">
              Supervision Administrateur
            </span>
            <h1 className="mt-0.5 font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
              Administration &amp; Supervision
            </h1>
            <p className="mt-1.5 text-sm text-[#cde2dc] leading-relaxed">
              Supervisez les comptes créés, vérifiez les adresses e-mail, inspectez les portails de chaque étudiant et modérez les contenus.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={reload}
          disabled={loading}
          className="glar-btn bg-[#ecc04c] text-[#051b18] hover:bg-[#f2ce6d] font-bold shadow-md w-full sm:w-auto shrink-0"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </section>

      {/* Statistiques globales */}
      {totals && (
        <section className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 xl:grid-cols-9 gap-2.5 sm:gap-3">
          {[
            { label: 'Comptes', val: totals.totalUsers },
            { label: 'Actifs', val: totals.activeUsers },
            { label: 'Portails', val: totals.portails },
            { label: 'Semestres', val: totals.semestres },
            { label: 'UE', val: totals.ues },
            { label: 'Matières', val: totals.matieres },
            { label: 'Supports', val: totals.documents },
            { label: 'Notes', val: totals.notes },
            { label: 'Soutenances', val: totals.soutenances },
          ].map((kpi) => (
            <div key={kpi.label} className="bm-kpi-tile p-3.5 sm:p-4">
              <div className="font-display text-xl sm:text-2xl font-bold leading-none text-[var(--ink)] tabular-nums">
                {kpi.val}
              </div>
              <div className="mt-1.5 text-xs font-semibold text-[var(--mute)]">{kpi.label}</div>
            </div>
          ))}
        </section>
      )}

      {generatedRecovery && (
        <div
          role="status"
          className="rounded-xl border border-dashed border-[var(--ambre)] bg-[var(--ambre-tint)] p-4 flex flex-wrap items-center justify-between gap-4"
        >
          <div>
            <p className="font-bold text-[var(--ink)]">
              Nouveau code de récupération pour {generatedRecovery.username}
            </p>
            <p className="my-1 font-mono-num font-bold text-xl tracking-wider text-[var(--ink)] select-all">
              {generatedRecovery.code}
            </p>
            <p className="text-xs text-[var(--ambre-ink)]">
              Communiquez ce code à l&apos;étudiant de manière sécurisée.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setGeneratedRecovery(null)}
            className="glar-btn glar-btn-outline glar-btn-sm"
          >
            Fermer
          </button>
        </div>
      )}

      {/* Répertoire des comptes utilisateurs */}
      <section className="bm-section-card">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[var(--line)]">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--ink)]">
            Comptes supervisés ({users.length})
          </h2>

          <div className="relative w-full sm:w-72">
            <Search className="h-4 w-4 text-[var(--mute)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              placeholder="Rechercher par nom ou e-mail…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="glar-input pl-9 min-h-[38px]"
            />
          </div>
        </div>

        {/* Cartes mobiles (< md) pour éviter tout défilement horizontal du tableau */}
        <div className="md:hidden divide-y divide-[var(--line-soft)]">
          {users.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--mute)]">
              Aucun compte ne correspond à votre recherche.
            </div>
          ) : (
            users.map((u) => {
              const isSelected = selectedUserId === u.id;
              const isSelf = u.id === currentUser.id;
              return (
                <div
                  key={u.id}
                  className={`p-4 space-y-3 ${isSelected ? 'bg-[var(--brand-tint)]/35' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--ink)] break-words">
                        {u.username}
                        {isSelf && (
                          <span className="ml-1.5 text-xs font-normal text-[var(--brand)]">(vous)</span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--ink-soft)] truncate mt-0.5">
                        {u.email || 'Aucun e-mail'}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        u.is_active
                          ? 'bg-[var(--vert-tint)] text-[var(--vert-ink)]'
                          : 'bg-[var(--rouge-tint)] text-[var(--rouge-ink)]'
                      }`}
                    >
                      {u.role === 'admin' ? 'Admin' : 'Étudiant'} · {u.is_active ? 'Actif' : 'Suspendu'}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <TricolorBar tally={u.stats.tally} />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-soft)] tabular-nums">
                      <span>
                        {u.stats.portails} portail{u.stats.portails > 1 ? 's' : ''} · {u.stats.matieres} mat · {u.stats.documents} doc
                      </span>
                      <span>{u.stats.tally.v} révisée(s)</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-[11px] text-[var(--mute)] tabular-nums">
                      {u.last_login_at
                        ? new Date(u.last_login_at).toLocaleDateString('fr-FR')
                        : 'Jamais connecté'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectTab('programme');
                        inspectUser(u.id);
                      }}
                      className={`glar-btn glar-btn-sm ${
                        isSelected ? 'glar-btn-primary' : 'glar-btn-outline'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Inspecter
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--paper)]/70 text-xs font-semibold uppercase tracking-wide text-[var(--ink-soft)]">
                <th className="py-3 px-5">Utilisateur &amp; E-mail</th>
                <th className="py-3 px-4">Rôle &amp; État</th>
                <th className="py-3 px-4">Portails &amp; Programme</th>
                <th className="py-3 px-4">Progression</th>
                <th className="py-3 px-4">Contenus</th>
                <th className="py-3 px-4">Dernière connexion</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-soft)]">
              {users.map((u) => {
                const isSelected = selectedUserId === u.id;
                const isSelf = u.id === currentUser.id;
                return (
                  <tr
                    key={u.id}
                    className={isSelected ? 'bg-[var(--brand-tint)]/35' : 'hover:bg-[var(--paper)]/50'}
                  >
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-[var(--ink)]">
                        {u.username}
                        {isSelf && (
                          <span className="ml-2 text-xs font-normal text-[var(--brand)]">(vous)</span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--ink-soft)] flex items-center gap-1.5 mt-0.5">
                        <span className="truncate max-w-[200px]">{u.email || 'Aucun e-mail'}</span>
                        {u.email && (
                          <span
                            className={`font-semibold ${
                              u.email_verified ? 'text-[var(--vert-ink)]' : 'text-[var(--ambre-ink)]'
                            }`}
                          >
                            · {u.email_verified ? 'Vérifié' : 'En attente'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-0.5 text-xs">
                        <span className="font-semibold text-[var(--ink)]">
                          {u.role === 'admin' ? 'Administrateur' : 'Étudiant'}
                        </span>
                        <span
                          className={
                            u.is_active ? 'text-[var(--vert-ink)]' : 'text-[var(--rouge-ink)] font-semibold'
                          }
                        >
                          {u.is_active ? 'Actif' : 'Suspendu'}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 tabular-nums text-[var(--ink-soft)]">
                      <span className="block font-semibold text-[var(--ink)] text-xs">
                        {u.stats.portails} portail{u.stats.portails > 1 ? 's' : ''}
                      </span>
                      <span className="text-xs">
                        {u.stats.semestres} sem · {u.stats.ues} UE · {u.stats.matieres} mat
                      </span>
                    </td>
                    <td className="py-3.5 px-4 min-w-[140px]">
                      <TricolorBar tally={u.stats.tally} />
                      <span className="mt-1 block text-xs text-[var(--mute)] tabular-nums">
                        {u.stats.tally.v} révisée(s)
                      </span>
                    </td>
                    <td className="py-3.5 px-4 tabular-nums text-xs text-[var(--ink-soft)]">
                      {u.stats.documents} doc · {u.stats.notes} note · {u.stats.videos} vid
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[var(--mute)] tabular-nums">
                      {u.last_login_at
                        ? new Date(u.last_login_at).toLocaleString('fr-FR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Jamais'}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectTab('programme');
                            inspectUser(u.id);
                          }}
                          className={`glar-btn glar-btn-sm ${
                            isSelected ? 'glar-btn-primary' : 'glar-btn-outline'
                          }`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspecter
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {users.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-[var(--mute)]">
                    Aucun compte ne correspond à votre recherche.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Inspecteur détaillé de l'espace isolé d'un utilisateur */}
      {selectedUserId && (
        <section className="bm-section-card">
          {inspectLoading || !inspected ? (
            <div className="p-8 text-center text-sm text-[var(--ink-soft)]">
              Chargement de l&apos;espace utilisateur…
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-4 sm:py-5 border-b border-[var(--line)] bg-[var(--paper)]/50">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--ink)]">
                    Espace de {inspected.user.username}
                  </h2>
                  <p className="text-xs text-[var(--ink-soft)] mt-0.5 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>Créé le {new Date(inspected.user.created_at).toLocaleDateString('fr-FR')}</span>
                    <span>· {inspected.user.role === 'admin' ? 'Administrateur' : 'Étudiant'}</span>
                    <span>· {inspected.user.is_active ? 'Compte actif' : 'Compte suspendu'}</span>
                    {inspected.user.email && (
                      <span className="inline-flex items-center gap-1">
                        · {inspected.user.email}{' '}
                        {inspected.user.email_verified ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--vert)]" />
                        ) : (
                          <span className="text-[var(--ambre-ink)] font-semibold">(non vérifié)</span>
                        )}
                      </span>
                    )}
                  </p>
                </div>

                {/* Actions administrateur sur le compte */}
                <div className="flex flex-wrap gap-2">
                  {!inspected.user.email_verified && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        manageUser(inspected.user.id, { action: 'verify_email' }, inspected.user.username)
                      }
                      className="glar-btn glar-btn-outline glar-btn-sm"
                    >
                      <MailCheck className="h-3.5 w-3.5 text-[var(--vert)]" />
                      Valider l&apos;e-mail
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      manageUser(inspected.user.id, { action: 'seed_starter' }, inspected.user.username)
                    }
                    className="glar-btn glar-btn-outline glar-btn-sm"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Importer L3 GLAR
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      manageUser(inspected.user.id, { action: 'reset_recovery' }, inspected.user.username)
                    }
                    className="glar-btn glar-btn-outline glar-btn-sm"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Code récupération
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setResetPwdTarget({ id: inspected.user.id, username: inspected.user.username });
                      setNewUserPassword('');
                    }}
                    className="glar-btn glar-btn-outline glar-btn-sm"
                  >
                    Mot de passe
                  </button>

                  {inspected.user.id !== currentUser.id && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          manageUser(
                            inspected.user.id,
                            {
                              action: 'set_role',
                              role: inspected.user.role === 'admin' ? 'user' : 'admin',
                            },
                            inspected.user.username
                          )
                        }
                        className="glar-btn glar-btn-outline glar-btn-sm"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        {inspected.user.role === 'admin' ? 'Passer Étudiant' : 'Promouvoir Admin'}
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          manageUser(inspected.user.id, { action: 'toggle_active' }, inspected.user.username)
                        }
                        className="glar-btn glar-btn-outline glar-btn-sm"
                      >
                        {inspected.user.is_active ? (
                          <>
                            <UserX className="h-3.5 w-3.5 text-[var(--rouge-ink)]" />
                            Suspendre
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5 text-[var(--vert-ink)]" />
                            Réactiver
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Supprimer définitivement le compte ${inspected.user.username} et toutes ses données ?`
                            )
                          ) {
                            manageUser(inspected.user.id, { action: 'delete_user' }, inspected.user.username);
                          }
                        }}
                        className="glar-btn glar-btn-danger glar-btn-sm"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Supprimer compte
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Onglets de l'inspecteur */}
              <div className="flex overflow-x-auto flex-nowrap sm:flex-wrap gap-1 px-4 sm:px-6 py-3 border-b border-[var(--line)] bg-white">
                {(
                  [
                    { id: 'portails', label: `Portails (${inspected.portails?.length || 0})` },
                    { id: 'programme', label: `Programme (${inspected.programme.totals.matieres})` },
                    { id: 'documents', label: `Documents (${inspected.documents.length})` },
                    { id: 'notes', label: `Notes (${inspected.notes.length})` },
                    { id: 'videos', label: `Vidéos (${inspected.videos.length})` },
                    { id: 'soutenance', label: 'Soutenance' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInspectTab(t.id)}
                    className={`rounded-lg px-3 py-1.5 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      inspectTab === t.id
                        ? 'bg-[var(--brand-tint)] text-[var(--brand)]'
                        : 'text-[var(--ink-soft)] hover:bg-[var(--line-soft)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="p-4 sm:p-6">
                {inspectTab === 'portails' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(inspected.portails || []).map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-4"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`grid place-items-center h-9 w-9 rounded-lg bg-gradient-to-br ${portailThemeGradient(
                              p.theme_couleur
                            )} text-white font-display font-bold text-xs shrink-0`}
                          >
                            {p.code_badge}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--ink)] truncate">
                              {p.nom}{' '}
                              {p.is_default && (
                                <span className="text-xs font-normal text-[var(--brand)]">(Principal)</span>
                              )}
                            </div>
                            <div className="text-xs text-[var(--mute)] truncate">
                              {p.sous_titre || 'Portail personnalisé'}
                            </div>
                          </div>
                        </div>

                        {!p.is_default && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Supprimer le portail « ${p.nom} » ?`)) {
                                deleteContent(inspected.user.id, 'portail', p.id);
                              }
                            }}
                            className="glar-btn glar-btn-danger glar-btn-sm shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Supprimer
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {inspectTab === 'programme' && (
                  <div className="space-y-6">
                    {inspected.programme.semestres.length === 0 ? (
                      <p className="text-sm text-[var(--mute)]">Aucun semestre créé par cet utilisateur.</p>
                    ) : (
                      inspected.programme.semestres.map((sem) => (
                        <div key={sem.id} className="rounded-xl border border-[var(--line)] p-4 space-y-3">
                          <div className="flex items-center justify-between gap-3">
                            <h3 className="font-display text-lg font-bold text-[var(--ink)]">
                              {sem.nom_semestre}
                            </h3>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Supprimer le semestre « ${sem.nom_semestre} » ?`)) {
                                  deleteContent(inspected.user.id, 'semestre', sem.id);
                                }
                              }}
                              className="glar-btn glar-btn-danger glar-btn-sm"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Supprimer
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {sem.ues.map((ue) => (
                              <div key={ue.id} className="rounded-lg border border-[var(--line-soft)] p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-[var(--ink)]">{ue.nom_ue}</span>
                                  <button
                                    type="button"
                                    aria-label={`Supprimer ${ue.nom_ue}`}
                                    onClick={() => {
                                      if (window.confirm(`Supprimer l'UE « ${ue.nom_ue} » ?`)) {
                                        deleteContent(inspected.user.id, 'ue', ue.id);
                                      }
                                    }}
                                    className="p-1 rounded text-[var(--mute)] hover:text-[var(--rouge-ink)] cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <ul className="space-y-1.5 text-sm">
                                  {ue.matieres.map((m) => (
                                    <li key={m.id} className="flex items-center justify-between gap-2">
                                      <span className="text-[var(--ink-soft)] truncate">{m.nom_matiere}</span>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statutToneClass(m.statut)}`}>
                                          {m.statut}
                                        </span>
                                        <button
                                          type="button"
                                          aria-label={`Supprimer ${m.nom_matiere}`}
                                          onClick={() => deleteContent(inspected.user.id, 'matiere', m.id)}
                                          className="p-1 rounded text-[var(--mute)] hover:text-[var(--rouge-ink)] cursor-pointer"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {inspectTab === 'documents' && (
                  <div className="space-y-3">
                    {inspected.documents.length === 0 ? (
                      <p className="text-sm text-[var(--mute)]">Aucun document téléversé.</p>
                    ) : (
                      <ul className="divide-y divide-[var(--line-soft)]">
                        {inspected.documents.map((doc) => (
                          <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0">
                            <div className="min-w-0">
                              <span className="block font-semibold text-[var(--ink)] break-words">
                                {doc.document_name}
                              </span>
                              <span className="text-xs text-[var(--mute)] tabular-nums">
                                {doc.ext.toUpperCase()} · {formatBytes(doc.file_size)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              {doc.ouvrable && (
                                <button
                                  type="button"
                                  onClick={() => openDocument(doc, false)}
                                  className="glar-btn glar-btn-outline glar-btn-sm"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  Voir
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openDocument(doc, true)}
                                className="glar-btn glar-btn-outline glar-btn-sm"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Télécharger
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteContent(inspected.user.id, 'document', doc.id)}
                                className="glar-btn glar-btn-danger glar-btn-sm"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Supprimer
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {inspectTab === 'notes' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {inspected.notes.length === 0 ? (
                      <p className="text-sm text-[var(--mute)]">Aucune note enregistrée.</p>
                    ) : (
                      inspected.notes.map((n) => (
                        <div key={n.id} className="rounded-xl border border-[var(--line)] p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="font-display font-bold text-[var(--ink)]">{n.titre}</h4>
                            <button
                              type="button"
                              onClick={() => deleteContent(inspected.user.id, 'note', n.id)}
                              className="p-1 rounded text-[var(--mute)] hover:text-[var(--rouge-ink)] cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="text-sm text-[var(--ink-soft)] whitespace-pre-line">{n.contenu}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {inspectTab === 'videos' && (
                  <div className="space-y-3">
                    {inspected.videos.length === 0 ? (
                      <p className="text-sm text-[var(--mute)]">Aucune vidéo ajoutée.</p>
                    ) : (
                      <ul className="divide-y divide-[var(--line-soft)]">
                        {inspected.videos.map((v) => (
                          <li key={v.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5 first:pt-0">
                            <div className="min-w-0">
                              <span className="font-semibold text-[var(--ink)] break-words">{v.titre}</span>
                              <span className="block text-xs text-[var(--mute)] font-mono-num">
                                YouTube ID : {v.youtube_id} {v.matiere_id ? `· Matière #${v.matiere_id}` : '· Motivation'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteContent(inspected.user.id, 'video', v.id)}
                              className="glar-btn glar-btn-danger glar-btn-sm w-full sm:w-auto shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Supprimer
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {inspectTab === 'soutenance' && (
                  <div className="space-y-4 text-sm">
                    <div className="rounded-xl border border-[var(--line)] p-4 space-y-1">
                      <p>
                        <strong className="text-[var(--ink)]">Sujet :</strong>{' '}
                        {inspected.soutenance.infos.titre || 'Non renseigné'}
                      </p>
                      <p>
                        <strong className="text-[var(--ink)]">Date :</strong>{' '}
                        {inspected.soutenance.infos.date_soutenance || 'Non fixée'}
                      </p>
                      <p>
                        <strong className="text-[var(--ink)]">Lieu :</strong>{' '}
                        {inspected.soutenance.infos.lieu || 'Non renseigné'}
                      </p>
                      <p>
                        <strong className="text-[var(--ink)]">Jury :</strong>{' '}
                        {inspected.soutenance.infos.jury || 'Non renseigné'}
                      </p>
                    </div>
                    <p className="text-[var(--ink-soft)] tabular-nums">
                      Plan : {inspected.soutenance.plan.length} étape(s) · Questions jury :{' '}
                      {inspected.soutenance.questions.length} · Tâches :{' '}
                      {inspected.soutenance.taches.filter((t) => Number(t.fait) === 1).length}/
                      {inspected.soutenance.taches.length}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      <Modal
        open={Boolean(resetPwdTarget)}
        onClose={() => setResetPwdTarget(null)}
        title={`Réinitialiser le mot de passe — ${resetPwdTarget?.username || ''}`}
      >
        <form onSubmit={handleResetPwdSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="admin-reset-pwd-input" className="block text-sm font-semibold">
              Nouveau mot de passe
            </label>
            <input
              id="admin-reset-pwd-input"
              type="password"
              required
              minLength={8}
              maxLength={72}
              className="glar-input"
              placeholder="8 caractères minimum, lettre + chiffre"
              value={newUserPassword}
              onChange={(e) => setNewUserPassword(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResetPwdTarget(null)} className="glar-btn glar-btn-ghost">
              Annuler
            </button>
            <button type="submit" disabled={busy} className="glar-btn glar-btn-primary">
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      <DocumentPreviewModal preview={preview} onClose={closePreview} />
    </div>
  );
}
