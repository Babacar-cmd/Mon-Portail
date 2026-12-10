import { FormEvent, useState } from 'react';
import { BookOpen, Layers, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useDashboardController } from '../../controllers/useDashboardController';
import type { MatiereStatut, Portail, User } from '../../models/types';
import { Modal } from '../components/Modal';
import { portailThemeGradient } from '../components/PortailModal';
import { statutToneClass, TricolorBar, TricolorLegend } from '../components/TricolorBar';

export function DashboardView({
  user,
  activePortail,
  onOpenMatiere,
  onOpenCreatePortail,
  onEditActivePortail,
  notify,
}: {
  user: User;
  activePortail: Portail | null;
  onOpenMatiere: (matiereId: number) => void;
  onOpenCreatePortail: () => void;
  onEditActivePortail: () => void;
  notify: (kind: 'success' | 'error', text: string) => void;
}) {
  const {
    data,
    loading,
    busy,
    importStarter,
    addSemestre,
    addUe,
    addMatiere,
    renameItem,
    updateStatut,
    deleteSemestre,
    deleteUe,
    deleteMatiere,
  } = useDashboardController(notify);

  const [showAddSemestre, setShowAddSemestre] = useState(false);
  const [semestreName, setSemestreName] = useState('');

  const [showAddUe, setShowAddUe] = useState(false);
  const [ueSemestreId, setUeSemestreId] = useState<number>(0);
  const [ueName, setUeName] = useState('');

  const [showAddMatiere, setShowAddMatiere] = useState(false);
  const [matUeId, setMatUeId] = useState<number>(0);
  const [matName, setMatName] = useState('');

  const [renameTarget, setRenameTarget] = useState<{
    type: 'semestre' | 'ue' | 'matiere';
    id: number;
    label: string;
    value: string;
  } | null>(null);

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-10">
        <div className="glar-card p-8 text-center text-sm text-[var(--ink-soft)]">
          Chargement de votre programme…
        </div>
      </div>
    );
  }

  const semestres = data?.semestres || [];
  const allUes = semestres.flatMap((s) =>
    s.ues.map((u) => ({ ...u, nom_semestre: s.nom_semestre }))
  );
  const globalTally = data?.global || { v: 0, e: 0, a: 0 };
  const totalMatieres = data?.totals.matieres || 0;
  const pctDone = totalMatieres > 0 ? Math.round((globalTally.v / totalMatieres) * 100) : 0;

  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - pctDone / 100);

  const openAddUeModal = (defaultSemId?: number) => {
    setUeSemestreId(defaultSemId || semestres[0]?.id || 0);
    setUeName('');
    setShowAddUe(true);
  };

  const openAddMatModal = (defaultUeId?: number) => {
    setMatUeId(defaultUeId || allUes[0]?.id || 0);
    setMatName('');
    setShowAddMatiere(true);
  };

  const handleSubmitSemestre = async (e: FormEvent) => {
    e.preventDefault();
    if (!semestreName.trim()) return;
    if (await addSemestre(semestreName.trim())) {
      setSemestreName('');
      setShowAddSemestre(false);
    }
  };

  const handleSubmitUe = async (e: FormEvent) => {
    e.preventDefault();
    if (!ueSemestreId || !ueName.trim()) return;
    if (await addUe(ueSemestreId, ueName.trim())) {
      setUeName('');
      setShowAddUe(false);
    }
  };

  const handleSubmitMatiere = async (e: FormEvent) => {
    e.preventDefault();
    if (!matUeId || !matName.trim()) return;
    if (await addMatiere(matUeId, matName.trim())) {
      setMatName('');
      setShowAddMatiere(false);
    }
  };

  const handleSubmitRename = async (e: FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameTarget.value.trim()) return;
    if (await renameItem(renameTarget.type, renameTarget.id, renameTarget.value.trim())) {
      setRenameTarget(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-8 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-7">
        <div>
          {activePortail && (
            <div className="mb-2 inline-flex items-center gap-2 text-xs font-semibold text-[var(--ink-soft)]">
              <span
                className={`inline-grid place-items-center h-6 px-2 rounded-md bg-gradient-to-br ${portailThemeGradient(
                  activePortail.theme_couleur
                )} text-white font-display font-bold text-[11px]`}
              >
                {activePortail.code_badge}
              </span>
              <span className="text-[var(--ink)]">{activePortail.nom}</span>
              <button
                type="button"
                onClick={onEditActivePortail}
                title="Personnaliser ce portail"
                className="p-1 rounded hover:bg-[var(--line-soft)] text-[var(--mute)] hover:text-[var(--ink)] cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)]">
            Bonjour {user.username}
          </h1>
          <p className="mt-1.5 text-[var(--ink-soft)] max-w-[54ch]">
            Suivez votre avancement par semestre dans{' '}
            <strong className="text-[var(--ink)]">{activePortail?.nom || 'GLAR Portail'}</strong> et cliquez sur une matière pour ouvrir vos supports et notes.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap gap-2 w-full lg:w-auto">
          <button type="button" onClick={onOpenCreatePortail} className="glar-btn glar-btn-outline">
            <Layers className="h-4 w-4 shrink-0" />
            Créer mon Portail
          </button>
          <button type="button" onClick={() => setShowAddSemestre(true)} className="glar-btn glar-btn-outline">
            <Plus className="h-4 w-4 shrink-0" />
            Ajouter un semestre
          </button>
          <button
            type="button"
            disabled={semestres.length === 0}
            onClick={() => openAddUeModal()}
            className="glar-btn glar-btn-outline"
          >
            <Plus className="h-4 w-4 shrink-0" />
            Ajouter une UE
          </button>
          <button
            type="button"
            disabled={allUes.length === 0}
            onClick={() => openAddMatModal()}
            className="glar-btn glar-btn-primary"
          >
            <Plus className="h-4 w-4 shrink-0" />
            Ajouter une matière
          </button>
        </div>
      </div>

      {/* Résumé global architectural avec anneau de progression */}
      <section className="glar-hero-surface bm-hero-panel text-white p-6 sm:p-8 grid grid-cols-1 md:grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-6 md:gap-8">
        <div className="relative h-24 w-24 shrink-0 mx-auto md:mx-0">
          <svg
            className="h-24 w-24 -rotate-90 drop-shadow-[0_0_12px_rgba(236,192,76,0.28)]"
            viewBox="0 0 84 84"
            aria-hidden="true"
          >
            <circle
              cx="42"
              cy="42"
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="7"
            />
            <circle
              cx="42"
              cy="42"
              r={ringRadius}
              fill="none"
              stroke="var(--gold)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              style={{ transition: 'stroke-dashoffset 0.5s ease' }}
            />
          </svg>
          <div className="absolute inset-0 grid place-items-center font-display font-bold text-xl text-white tabular-nums">
            {pctDone}%
          </div>
        </div>

        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-white">
            Progression — {activePortail?.nom || 'GLAR Portail'}
          </h2>
          <p className="mt-1 mb-4 text-sm text-[#c3dcd5] tabular-nums">
            {totalMatieres === 0
              ? 'Ajoutez un premier semestre pour commencer votre programme de révision.'
              : `${globalTally.v} matière${globalTally.v > 1 ? 's' : ''} révisée${globalTally.v > 1 ? 's' : ''} sur ${totalMatieres}.`}
          </p>
          <TricolorBar tally={globalTally} size="lg" />
          <div className="mt-3.5 text-[#dcebe7]">
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs sm:text-sm tabular-nums">
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-[var(--vert)]" />
                <span>
                  <strong className="text-white">{globalTally.v}</strong> révisée{globalTally.v > 1 ? 's' : ''}
                </span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-[var(--ambre)]" />
                <span>
                  <strong className="text-white">{globalTally.e}</strong> en cours
                </span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-[var(--rouge)]" />
                <span>
                  <strong className="text-white">{globalTally.a}</strong> à revoir
                </span>
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 sm:gap-7 tabular-nums pt-4 md:pt-0 border-t md:border-t-0 md:border-l border-white/15 md:pl-8 text-center md:text-left">
          <div>
            <div className="font-display text-2xl sm:text-3xl font-bold leading-none text-[var(--gold)]">
              {data?.totals.semestres || 0}
            </div>
            <div className="mt-1.5 text-[11px] sm:text-xs uppercase tracking-wider text-[#9fc4bb] font-semibold">Semestres</div>
          </div>
          <div>
            <div className="font-display text-2xl sm:text-3xl font-bold leading-none text-white">
              {data?.totals.ues || 0}
            </div>
            <div className="mt-1.5 text-[11px] sm:text-xs uppercase tracking-wider text-[#9fc4bb] font-semibold">UE</div>
          </div>
          <div>
            <div className="font-display text-2xl sm:text-3xl font-bold leading-none text-white">
              {totalMatieres}
            </div>
            <div className="mt-1.5 text-[11px] sm:text-xs uppercase tracking-wider text-[#9fc4bb] font-semibold">Matières</div>
          </div>
        </div>
      </section>

      {/* Liste des semestres */}
      {semestres.length === 0 ? (
        <section className="bm-dropzone mt-8 px-6 py-12 text-center">
          <span className="bm-pillar-crest mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl text-[var(--gold)]">
            <BookOpen className="h-6 w-6" />
          </span>
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">
            Aucun semestre dans {activePortail?.nom || 'ce portail'}
          </h2>
          <p className="mt-1.5 text-sm text-[var(--ink-soft)] max-w-md mx-auto">
            {activePortail?.is_default
              ? 'Importez le programme complet Licence 3 GLAR avec vos supports de cours, ou créez un semestre personnalisé.'
              : 'Créez votre premier semestre sur mesure pour ce portail, ou importez le modèle L3 GLAR comme base.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setShowAddSemestre(true)}
              className="glar-btn glar-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Créer un semestre
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={importStarter}
              className="glar-btn glar-btn-outline"
            >
              <Sparkles className="h-4 w-4" />
              Importer le modèle L3 GLAR
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-12 mt-10">
          {semestres.map((sem, semIndex) => {
            const semTotal = sem.tally.v + sem.tally.e + sem.tally.a;
            const semPct = semTotal > 0 ? Math.round((sem.tally.v / semTotal) * 100) : 0;

            return (
              <section key={sem.id}>
                <div className="relative grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(210px,300px)_auto] items-start lg:items-end gap-4 pb-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="bm-pillar-crest grid h-11 w-11 shrink-0 place-items-center rounded-xl font-mono-num text-sm font-bold text-[var(--gold)] tabular-nums">
                      S{semIndex + 1}
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)] break-words">
                        {sem.nom_semestre}
                      </h2>
                      <p className="mt-0.5 text-sm text-[var(--ink-soft)] tabular-nums">
                        {sem.ues.length} UE · {semTotal} matière{semTotal > 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <TricolorBar tally={sem.tally} />
                    <p className="text-xs text-[var(--ink-soft)] tabular-nums">
                      {semTotal > 0 ? (
                        <>
                          <strong className="text-[var(--ink)]">{semPct} %</strong> révisées ({sem.tally.v}/{semTotal})
                        </>
                      ) : (
                        'Aucune matière'
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openAddUeModal(sem.id)}
                      className="glar-btn glar-btn-ghost glar-btn-sm"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      UE
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRenameTarget({
                          type: 'semestre',
                          id: sem.id,
                          label: 'Renommer le semestre',
                          value: sem.nom_semestre,
                        })
                      }
                      className="glar-btn glar-btn-ghost glar-btn-sm"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Renommer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Supprimer « ${sem.nom_semestre} » ainsi que ses UE et matières ?`)) {
                          deleteSemestre(sem.id);
                        }
                      }}
                      className="glar-btn glar-btn-danger glar-btn-sm"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer
                    </button>
                  </div>
                  <div
                    className="lg:col-span-3 h-[2px] w-full rounded-full"
                    style={{
                      background:
                        'linear-gradient(90deg, var(--ink) 0%, rgba(12, 88, 72, 0.35) 60%, rgba(236, 192, 76, 0.65) 100%)',
                    }}
                    aria-hidden="true"
                  />
                </div>

                {sem.ues.length === 0 ? (
                  <div className="bm-dropzone mt-5 p-6 text-center">
                    <p className="text-sm text-[var(--ink-soft)]">Ce semestre ne contient pas encore d&apos;UE.</p>
                    <button
                      type="button"
                      onClick={() => openAddUeModal(sem.id)}
                      className="glar-btn glar-btn-outline glar-btn-sm mt-3"
                    >
                      Ajouter une UE dans {sem.nom_semestre}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-5">
                    {sem.ues.map((ue, ueIndex) => (
                      <motion.article
                        key={ue.id}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, delay: Math.min(ueIndex * 0.04, 0.2) }}
                        className="bm-ue-card flex flex-col"
                      >
                        <TricolorBar tally={ue.tally} size="xs" />

                        <div className="flex-1 p-5 pb-2.5">
                          <div className="flex items-start justify-between gap-2 mb-3">
                            <h3 className="font-display text-lg font-bold leading-snug text-[var(--ink)] break-words">
                              {ue.nom_ue}
                            </h3>
                            <div className="flex items-center shrink-0">
                              <button
                                type="button"
                                aria-label={`Renommer ${ue.nom_ue}`}
                                title="Renommer"
                                onClick={() =>
                                  setRenameTarget({
                                    type: 'ue',
                                    id: ue.id,
                                    label: "Renommer l'UE",
                                    value: ue.nom_ue,
                                  })
                                }
                                className="p-1.5 rounded-lg text-[var(--mute)] hover:bg-[var(--brand-tint)] hover:text-[var(--brand)] cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Supprimer ${ue.nom_ue}`}
                                title="Supprimer"
                                onClick={() => {
                                  if (window.confirm(`Supprimer l'UE « ${ue.nom_ue} » et toutes ses matières ?`)) {
                                    deleteUe(ue.id);
                                  }
                                }}
                                className="p-1.5 rounded-lg text-[var(--mute)] hover:bg-[var(--rouge-tint)] hover:text-[var(--rouge-ink)] cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          {ue.matieres.length === 0 ? (
                            <p className="py-3 border-t border-[var(--line-soft)] text-sm text-[var(--mute)]">
                              Aucune matière dans cette UE.
                            </p>
                          ) : (
                            <ul className="divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)]">
                              {ue.matieres.map((mat) => (
                                <li key={mat.id} className="py-3 space-y-2">
                                  <div className="flex items-start justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() => onOpenMatiere(mat.id)}
                                      className="text-left font-semibold text-[var(--ink)] hover:text-[var(--brand)] hover:underline break-words cursor-pointer leading-snug"
                                    >
                                      {mat.nom_matiere}
                                    </button>
                                    <div className="flex items-center shrink-0">
                                      <button
                                        type="button"
                                        aria-label={`Renommer ${mat.nom_matiere}`}
                                        title="Renommer"
                                        onClick={() =>
                                          setRenameTarget({
                                            type: 'matiere',
                                            id: mat.id,
                                            label: 'Renommer la matière',
                                            value: mat.nom_matiere,
                                          })
                                        }
                                        className="p-1 rounded-md text-[var(--mute)] hover:bg-[var(--brand-tint)] hover:text-[var(--brand)] cursor-pointer"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={`Supprimer ${mat.nom_matiere}`}
                                        title="Supprimer"
                                        onClick={() => {
                                          if (window.confirm(`Supprimer la matière « ${mat.nom_matiere} » et ses cours ?`)) {
                                            deleteMatiere(mat.id);
                                          }
                                        }}
                                        className="p-1 rounded-md text-[var(--mute)] hover:bg-[var(--rouge-tint)] hover:text-[var(--rouge-ink)] cursor-pointer"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs text-[var(--mute)] tabular-nums">
                                      {mat.docs_count} support{mat.docs_count > 1 ? 's' : ''} · {mat.notes_count} note{mat.notes_count > 1 ? 's' : ''}
                                    </span>

                                    <select
                                      aria-label={`Statut de ${mat.nom_matiere}`}
                                      value={mat.statut}
                                      onChange={(e) => updateStatut(mat.id, e.target.value as MatiereStatut)}
                                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold border border-transparent hover:border-black/20 cursor-pointer ${statutToneClass(mat.statut)}`}
                                    >
                                      <option value="A revoir">À revoir</option>
                                      <option value="En cours">En cours</option>
                                      <option value="Revisée">Révisée</option>
                                    </select>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="px-3 py-2.5 border-t border-[var(--line-soft)] bg-[#fafcfb]">
                          <button
                            type="button"
                            onClick={() => openAddMatModal(ue.id)}
                            className="glar-btn glar-btn-ghost glar-btn-sm text-[var(--brand)]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Ajouter une matière
                          </button>
                        </div>
                      </motion.article>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Keep reference to TricolorLegend used for consistent export */}
      <div className="sr-only">
        <TricolorLegend tally={globalTally} />
      </div>

      <Modal open={showAddSemestre} onClose={() => setShowAddSemestre(false)} title="Ajouter un semestre">
        <form onSubmit={handleSubmitSemestre} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-semestre-name" className="block text-sm font-semibold">
              Nom du semestre
            </label>
            <input
              id="new-semestre-name"
              type="text"
              required
              maxLength={120}
              className="glar-input"
              placeholder="ex : Semestre 5"
              value={semestreName}
              onChange={(e) => setSemestreName(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddSemestre(false)} className="glar-btn glar-btn-ghost">
              Annuler
            </button>
            <button type="submit" disabled={busy} className="glar-btn glar-btn-primary">
              Ajouter
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={showAddUe} onClose={() => setShowAddUe(false)} title="Ajouter une UE">
        <form onSubmit={handleSubmitUe} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-ue-sem" className="block text-sm font-semibold">
              Semestre
            </label>
            <select
              id="new-ue-sem"
              required
              className="glar-input"
              value={ueSemestreId}
              onChange={(e) => setUeSemestreId(Number(e.target.value))}
            >
              {semestres.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nom_semestre}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="new-ue-name" className="block text-sm font-semibold">
              Nom de l&apos;UE
            </label>
            <input
              id="new-ue-name"
              type="text"
              required
              maxLength={120}
              className="glar-input"
              placeholder="ex : Développement Web & Cloud"
              value={ueName}
              onChange={(e) => setUeName(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddUe(false)} className="glar-btn glar-btn-ghost">
              Annuler
            </button>
            <button type="submit" disabled={busy} className="glar-btn glar-btn-primary">
              Ajouter
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={showAddMatiere} onClose={() => setShowAddMatiere(false)} title="Ajouter une matière">
        <form onSubmit={handleSubmitMatiere} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-mat-ue" className="block text-sm font-semibold">
              Unité d&apos;enseignement (UE)
            </label>
            <select
              id="new-mat-ue"
              required
              className="glar-input"
              value={matUeId}
              onChange={(e) => setMatUeId(Number(e.target.value))}
            >
              {allUes.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nom_semestre} — {u.nom_ue}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="new-mat-name" className="block text-sm font-semibold">
              Nom de la matière
            </label>
            <input
              id="new-mat-name"
              type="text"
              required
              maxLength={120}
              className="glar-input"
              placeholder="ex : Sécurité réseau"
              value={matName}
              onChange={(e) => setMatName(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddMatiere(false)} className="glar-btn glar-btn-ghost">
              Annuler
            </button>
            <button type="submit" disabled={busy} className="glar-btn glar-btn-primary">
              Ajouter
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title={renameTarget?.label || 'Renommer'}
      >
        <form onSubmit={handleSubmitRename} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="rename-item-input" className="block text-sm font-semibold">
              Nouveau nom
            </label>
            <input
              id="rename-item-input"
              type="text"
              required
              maxLength={120}
              className="glar-input"
              value={renameTarget?.value || ''}
              onChange={(e) =>
                setRenameTarget((prev) => (prev ? { ...prev, value: e.target.value } : prev))
              }
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRenameTarget(null)} className="glar-btn glar-btn-ghost">
              Annuler
            </button>
            <button type="submit" disabled={busy} className="glar-btn glar-btn-primary">
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
