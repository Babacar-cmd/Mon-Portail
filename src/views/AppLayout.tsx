import { ReactNode, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  LogOut,
  Pencil,
  Plus,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ActiveView, ToastMessage } from '../controllers/useAppController';
import type { Portail, User } from '../models/types';
import { OfflineIndicator } from './components/OfflineIndicator';
import { portailThemeGradient } from './components/PortailModal';
import { PWAInstallButton } from './components/PWAInstallButton';

export function AppLayout({
  user,
  portails,
  activePortail,
  onSwitchPortail,
  onOpenCreatePortail,
  onEditPortail,
  activeView,
  onNavigate,
  onLogout,
  toast,
  onDismissToast,
  children,
}: {
  user: User;
  portails: Portail[];
  activePortail: Portail | null;
  onSwitchPortail: (id: number) => void;
  onOpenCreatePortail: () => void;
  onEditPortail: (portail: Portail) => void;
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  onLogout: () => void;
  toast: ToastMessage | null;
  onDismissToast: () => void;
  children: ReactNode;
}) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!switcherOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSwitcherOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [switcherOpen]);

  const navItems: Array<{ id: ActiveView; label: string; adminOnly?: boolean }> = [
    { id: 'programme', label: 'Mon programme' },
    { id: 'motivation', label: 'Motivation' },
    { id: 'soutenance', label: 'Soutenance' },
    ...(user.role === 'admin' ? [{ id: 'admin' as ActiveView, label: 'Administration', adminOnly: true }] : []),
  ];

  const isProgrammeActive = activeView === 'programme' || activeView === 'matiere';
  const badgeText = activePortail?.code_badge || 'L3';
  const brandTitle = activePortail?.nom || 'GLAR Portail';
  const brandSubtitle = activePortail?.sous_titre || 'Génie Logiciel et Administration Réseaux';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--paper)] text-[var(--ink)]">
      <div
        className="h-1 w-full"
        style={{
          background:
            'linear-gradient(90deg, var(--vert) 0 33.33%, var(--ambre) 33.33% 66.66%, var(--rouge) 66.66% 100%)',
        }}
        aria-hidden="true"
      />
      <OfflineIndicator />

      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex flex-wrap md:flex-nowrap items-center justify-between gap-x-4 gap-y-1 max-w-[1180px] px-4 sm:px-6 min-h-[66px] py-2 md:py-0">
          {/* Zone 1 : Marque & Sélecteur de Portail */}
          <div ref={switcherRef} className="relative flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('programme')}
              className="flex items-center gap-3 text-left cursor-pointer group"
              aria-label={`${brandTitle}, tableau de bord`}
            >
              <span
                className={`grid place-items-center h-9 w-9 rounded-[10px] bg-gradient-to-br ${portailThemeGradient(
                  activePortail?.theme_couleur
                )} text-white font-display font-extrabold text-sm tracking-tight shadow-sm group-hover:scale-105 transition-transform`}
              >
                {badgeText}
              </span>
              <span>
                <span className="block font-display font-bold text-base leading-tight text-[var(--ink)] max-w-[175px] truncate">
                  {brandTitle}
                </span>
                <span className="hidden lg:block text-[11px] text-[var(--mute)] leading-tight max-w-[220px] truncate">
                  {brandSubtitle}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSwitcherOpen((v) => !v)}
              aria-expanded={switcherOpen}
              aria-haspopup="menu"
              aria-label="Changer ou créer un Portail"
              title="Changer ou créer un Portail"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--paper)]/70 px-2 py-1.5 text-xs font-semibold text-[var(--ink-soft)] hover:border-[#9bb0a9] hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              <span className="hidden sm:inline">Portails ({portails.length || 1})</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${switcherOpen ? 'rotate-180' : ''}`} />
            </button>

            {switcherOpen && (
              <div
                role="menu"
                aria-label="Mes Portails"
                className="absolute left-0 top-full mt-2 w-72 sm:w-80 rounded-2xl border border-[var(--line)] bg-white p-2 shadow-2xl z-50"
              >
                <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--mute)]">
                  Mes Portails
                </div>

                <div className="max-h-64 overflow-y-auto space-y-1">
                  {portails.map((p) => {
                    const isActive = activePortail?.id === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center gap-2 rounded-xl p-1.5 transition-colors ${
                          isActive ? 'bg-[var(--brand-tint)]/75' : 'hover:bg-[var(--paper)]'
                        }`}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onSwitchPortail(p.id);
                            setSwitcherOpen(false);
                          }}
                          className="flex flex-1 items-center gap-2.5 text-left min-w-0 cursor-pointer"
                        >
                          <span
                            className={`grid place-items-center h-8 w-8 rounded-lg bg-gradient-to-br ${portailThemeGradient(
                              p.theme_couleur
                            )} text-white font-display font-bold text-xs shrink-0`}
                          >
                            {p.code_badge}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-[var(--ink)] truncate">
                              {p.nom}
                            </span>
                            <span className="block text-[11px] text-[var(--mute)] truncate">
                              {p.sous_titre || (p.is_default ? 'Portail principal' : 'Portail personnalisé')}
                            </span>
                          </span>
                          {isActive && <Check className="h-4 w-4 text-[var(--brand)] shrink-0" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSwitcherOpen(false);
                            onEditPortail(p);
                          }}
                          aria-label={`Personnaliser ${p.nom}`}
                          title="Personnaliser"
                          className="p-1.5 rounded-lg text-[var(--mute)] hover:bg-white hover:text-[var(--ink)] cursor-pointer shrink-0"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-2 pt-2 border-t border-[var(--line-soft)]">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setSwitcherOpen(false);
                      onOpenCreatePortail();
                    }}
                    className="glar-btn glar-btn-primary w-full glar-btn-sm justify-center"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Créer mon propre Portail
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Zone 2 : Navigation principale */}
          <nav
            className="order-3 md:order-2 flex basis-full md:basis-auto md:flex-1 items-center gap-1 pt-1 md:pt-0 md:ml-3 overflow-x-auto"
            aria-label="Navigation principale"
          >
            {navItems.map((item) => {
              const current =
                item.id === 'programme' ? isProgrammeActive : activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={current ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold whitespace-nowrap cursor-pointer transition-all ${
                    current
                      ? 'bg-[var(--brand-tint)] text-[var(--brand)] shadow-[inset_0_0_0_1px_rgba(12,88,72,0.16)]'
                      : 'text-[var(--ink-soft)] hover:bg-[var(--line-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  {item.adminOnly && <ShieldCheck className="h-4 w-4 shrink-0" />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3 : Compte, PWA & Déconnexion */}
          <div className="order-2 md:order-3 flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />

            <button
              type="button"
              onClick={() => onNavigate('compte')}
              aria-label="Mon compte"
              title="Mon compte"
              aria-current={activeView === 'compte' ? 'page' : undefined}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm font-semibold cursor-pointer transition-colors ${
                activeView === 'compte'
                  ? 'border-[var(--brand)] bg-[var(--brand-tint)] text-[var(--brand)]'
                  : 'border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:border-[#9bb0a9] hover:text-[var(--ink)]'
              }`}
            >
              <UserIcon className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline max-w-[9rem] truncate text-[var(--ink)]">
                {user.username}
              </span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="glar-btn glar-btn-outline glar-btn-sm"
              title="Se déconnecter"
            >
              <LogOut className="h-3.5 w-3.5 sm:hidden" />
              <span className="hidden sm:inline">Se déconnecter</span>
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="mx-auto w-full max-w-[1180px] px-4 sm:px-6 pt-4">
          <div
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-xs ${
              toast.kind === 'error'
                ? 'bg-[var(--rouge-tint)] border-[#f0c2ba] text-[var(--rouge-ink)]'
                : 'bg-[var(--vert-tint)] border-[#b4dec8] text-[var(--vert-ink)]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {toast.kind === 'error' ? (
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
              )}
              <span>{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={onDismissToast}
              aria-label="Fermer la notification"
              className="rounded p-0.5 opacity-75 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <motion.main
        key={`${activeView}-${activePortail?.id ?? 0}`}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="flex-1 w-full"
      >
        {children}
      </motion.main>
    </div>
  );
}
