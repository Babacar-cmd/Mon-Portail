import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../controllers/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Masquer complètement le bouton dès que l'application est installée sur l'appareil
  if (isInstalled) return null;

  const handleClick = async () => {
    try {
      const outcome = await promptInstall();
      if (outcome !== 'prompted') {
        setShowGuide(true);
      }
    } catch {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'glar-btn glar-btn-outline glar-btn-sm shrink-0'
            : 'glar-btn glar-btn-outline w-full'
        }
        title="Installer BM+ sur cet appareil"
      >
        <Download className="h-4 w-4 text-[var(--brand)] shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>Installer l&apos;application</span>
        {compact && <span className="sm:hidden">Installer</span>}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a1e24]/55 p-4 backdrop-blur-xs"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="glar-card w-full max-w-md p-6 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="BM+"
                  className="h-11 w-11 rounded-xl border border-[var(--line)]"
                />
                <div>
                  <h3 id="pwa-install-title" className="font-display text-base font-bold text-[var(--ink)]">
                    Installer BM+
                  </h3>
                  <p className="text-xs text-[var(--ink-soft)]">Accès direct depuis votre écran d’accueil</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fermer"
                className="rounded-lg p-1.5 text-[var(--mute)] hover:bg-[var(--line-soft)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-[var(--ink-soft)]">
              {isIOS ? (
                <ol className="space-y-2 rounded-xl bg-[var(--paper)] p-3.5 border border-[var(--line)]">
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num font-bold text-[var(--brand)]">1.</span>
                    <span>
                      Ouvrez cette page dans <strong>Safari</strong> puis touchez{' '}
                      <Share className="inline h-4 w-4 text-[var(--brand)]" /> <strong>Partager</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num font-bold text-[var(--brand)]">2.</span>
                    <span>
                      Choisissez <strong>Sur l’écran d’accueil</strong> puis validez <strong>Ajouter</strong>.
                    </span>
                  </li>
                </ol>
              ) : (
                <div className="rounded-xl bg-[var(--paper)] p-3.5 border border-[var(--line)]">
                  <p className="flex items-start gap-2">
                    <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" />
                    <span>
                      Dans Chrome, Edge ou Brave : ouvrez le menu du navigateur (<strong>⋮</strong>) ou cliquez sur
                      l’icône d’installation dans la barre d’adresse, puis sélectionnez{' '}
                      <strong>Installer l’application</strong> (ou <strong>Ajouter à l’écran d’accueil</strong>).
                    </span>
                  </p>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setShowGuide(false)} className="glar-btn glar-btn-primary">
                Compris
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
