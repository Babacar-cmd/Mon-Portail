import { FormEvent, useEffect, useState } from 'react';
import type { Portail, PortailTheme } from '../../models/types';
import { Modal } from './Modal';

export const PORTAIL_THEMES: Array<{
  id: PortailTheme;
  label: string;
  gradient: string;
  swatch: string;
}> = [
  { id: 'emerald', label: 'Émeraude', gradient: 'from-[#0e6855] to-[#06231f]', swatch: '#0c5848' },
  { id: 'cobalt', label: 'Cobalt', gradient: 'from-[#1d4ed8] to-[#0f2557]', swatch: '#1d4ed8' },
  { id: 'amber', label: 'Or & Ambre', gradient: 'from-[#d97706] to-[#6b3405]', swatch: '#d97706' },
  { id: 'burgundy', label: 'Pourpre', gradient: 'from-[#9f1239] to-[#4c0519]', swatch: '#9f1239' },
];

export function portailThemeGradient(theme?: PortailTheme): string {
  return PORTAIL_THEMES.find((t) => t.id === theme)?.gradient || PORTAIL_THEMES[0].gradient;
}

export function PortailModal({
  open,
  editingPortail,
  onClose,
  onSave,
}: {
  open: boolean;
  editingPortail?: Portail | null;
  onClose: () => void;
  onSave: (payload: {
    nom: string;
    sous_titre: string;
    code_badge: string;
    theme_couleur: PortailTheme;
    seedStarter: boolean;
  }) => Promise<void>;
}) {
  const [nom, setNom] = useState('');
  const [sousTitre, setSousTitre] = useState('');
  const [codeBadge, setCodeBadge] = useState('');
  const [theme, setTheme] = useState<PortailTheme>('cobalt');
  const [seedStarter, setSeedStarter] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingPortail) {
      setNom(editingPortail.nom);
      setSousTitre(editingPortail.sous_titre || '');
      setCodeBadge(editingPortail.code_badge || 'PT');
      setTheme(editingPortail.theme_couleur || 'emerald');
      setSeedStarter(false);
    } else {
      setNom('');
      setSousTitre('');
      setCodeBadge('');
      setTheme('cobalt');
      setSeedStarter(false);
    }
  }, [editingPortail, open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (nom.trim().length < 2) {
      setError('Donnez un nom d’au moins 2 caractères à votre portail.');
      return;
    }
    setBusy(true);
    try {
      await onSave({
        nom: nom.trim(),
        sous_titre: sousTitre.trim(),
        code_badge: codeBadge.trim(),
        theme_couleur: theme,
        seedStarter,
      });
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Impossible d’enregistrer ce portail.');
    } finally {
      setBusy(false);
    }
  };

  const previewBadge =
    codeBadge
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) ||
    nom
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('')
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3) ||
    'PT';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingPortail ? `Modifier « ${editingPortail.nom} »` : 'Créer mon propre Portail'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-3.5 rounded-xl border border-[var(--line)] bg-[var(--paper)]/70 p-3.5">
          <span
            className={`grid place-items-center h-11 w-11 rounded-xl bg-gradient-to-br ${portailThemeGradient(theme)} text-white font-display font-extrabold text-sm shadow-sm shrink-0`}
          >
            {previewBadge}
          </span>
          <div className="min-w-0">
            <span className="block font-display font-bold text-base text-[var(--ink)] truncate">
              {nom.trim() || 'Mon Portail personnalisé'}
            </span>
            <span className="block text-xs text-[var(--ink-soft)] truncate">
              {sousTitre.trim() || 'Filière, concours ou programme sur mesure'}
            </span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#f0c2ba] bg-[var(--rouge-tint)] px-3.5 py-2.5 text-sm text-[var(--rouge-ink)]"
          >
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="portail-nom" className="block text-sm font-semibold">
            Nom du Portail
          </label>
          <input
            id="portail-nom"
            type="text"
            required
            minLength={2}
            maxLength={120}
            className="glar-input"
            placeholder="ex : Portail Master IA, Portail BTS Réseaux…"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-3">
          <div className="space-y-1.5">
            <label htmlFor="portail-sub" className="block text-sm font-semibold">
              Sous-titre / Description
            </label>
            <input
              id="portail-sub"
              type="text"
              maxLength={180}
              className="glar-input"
              placeholder="ex : Génie Logiciel & Cloud"
              value={sousTitre}
              onChange={(e) => setSousTitre(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="portail-badge" className="block text-sm font-semibold">
              Sigle (2-4 car.)
            </label>
            <input
              id="portail-badge"
              type="text"
              maxLength={4}
              className="glar-input font-mono-num uppercase"
              placeholder="ex : M1"
              value={codeBadge}
              onChange={(e) => setCodeBadge(e.target.value.toUpperCase())}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-sm font-semibold">Couleur du Portail</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PORTAIL_THEMES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTheme(item.id)}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-all ${
                  theme === item.id
                    ? 'border-[var(--ink)] bg-[var(--paper)] shadow-xs'
                    : 'border-[var(--line)] bg-white hover:border-[#9bb0a9]'
                }`}
              >
                <span className="h-3.5 w-3.5 rounded-full shrink-0" style={{ backgroundColor: item.swatch }} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        {!editingPortail && (
          <label className="flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)]/70 p-3 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={seedStarter}
              onChange={(e) => setSeedStarter(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--brand)]"
            />
            <span>
              Importer le modèle L3 GLAR dans ce nouveau portail (sinon il démarre vierge).
            </span>
          </label>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="glar-btn glar-btn-ghost">
            Annuler
          </button>
          <button type="submit" disabled={busy} className="glar-btn glar-btn-primary">
            {busy ? 'Enregistrement…' : editingPortail ? 'Enregistrer' : 'Créer le Portail'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
