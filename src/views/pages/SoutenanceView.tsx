import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  CheckSquare,
  HelpCircle,
  ListOrdered,
  Pencil,
  Play,
  Pause,
  Plus,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react';
import { useSoutenanceController } from '../../controllers/useSoutenanceController';
import type { SoutenanceQuestionItem } from '../../models/types';
import { Modal } from '../components/Modal';

function formatChrono(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function SoutenanceView({
  notify,
}: {
  notify: (kind: 'success' | 'error', text: string) => void;
}) {
  const {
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
  } = useSoutenanceController(notify);

  // Infos form local state synced on data arrival
  const [titre, setTitre] = useState('');
  const [dateSout, setDateSout] = useState('');
  const [lieu, setLieu] = useState('');
  const [jury, setJury] = useState('');
  const [dureeMin, setDureeMin] = useState('');

  useEffect(() => {
    if (!data) return;
    setTitre(data.infos.titre || '');
    setDateSout(data.infos.date_soutenance ? data.infos.date_soutenance.slice(0, 16) : '');
    setLieu(data.infos.lieu || '');
    setJury(data.infos.jury || '');
    setDureeMin(data.infos.duree_min ? String(data.infos.duree_min) : '');
  }, [data]);

  // Countdown tick
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Plan form
  const [planTitre, setPlanTitre] = useState('');
  const [planMinutes, setPlanMinutes] = useState('3');

  // Stopwatch
  const [elapsedSec, setElapsedSec] = useState(0);
  const [running, setRunning] = useState(false);
  const startOffsetRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return;
    startOffsetRef.current = Date.now() - elapsedSec * 1000;
    const id = setInterval(() => {
      if (startOffsetRef.current !== null) {
        setElapsedSec(Math.floor((Date.now() - startOffsetRef.current) / 1000));
      }
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // Questions state
  const [qText, setQText] = useState('');
  const [qReponse, setQReponse] = useState('');
  const [openQuestionIds, setOpenQuestionIds] = useState<Set<number>>(new Set());
  const [editingQ, setEditingQ] = useState<SoutenanceQuestionItem | null>(null);
  const [editQText, setEditQText] = useState('');
  const [editQResp, setEditQResp] = useState('');

  // Tâches state
  const [tacheTexte, setTacheTexte] = useState('');

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-10">
        <div className="glar-card p-8 text-center text-sm text-[var(--ink-soft)]">
          Chargement de la préparation soutenance…
        </div>
      </div>
    );
  }

  const infos = data?.infos;
  const plan = data?.plan || [];
  const questions = data?.questions || [];
  const taches = data?.taches || [];

  // Countdown calculation
  const targetMs = infos?.date_soutenance ? new Date(infos.date_soutenance).getTime() : null;
  let bigCountdown = 'Date à fixer';
  let subCountdown = 'Renseignez la date et l’heure ci-dessous pour lancer le compte à rebours.';
  let cDays = 0;
  let cHours = 0;
  let cMins = 0;
  let cSecs = 0;

  if (targetMs && !Number.isNaN(targetMs)) {
    const diff = targetMs - nowMs;
    if (diff <= 0) {
      bigCountdown = 'Jour J';
      subCountdown = 'Bon courage pour votre soutenance !';
    } else {
      const totalSec = Math.floor(diff / 1000);
      cDays = Math.floor(totalSec / 86400);
      cHours = Math.floor((totalSec % 86400) / 3600);
      cMins = Math.floor((totalSec % 3600) / 60);
      cSecs = totalSec % 60;
      bigCountdown = `J-${cDays}`;
      subCountdown = new Date(targetMs).toLocaleString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }

  // Plan totals
  const planTotalMin = plan.reduce((acc, p) => acc + Number(p.minutes || 0), 0);
  const targetMin = infos?.duree_min || 0;
  const planPct = targetMin > 0 ? Math.min(100, Math.round((planTotalMin / targetMin) * 100)) : 0;
  const planOver = targetMin > 0 && planTotalMin > targetMin;
  const planFull = targetMin > 0 && planTotalMin === targetMin;

  // Chrono meter
  const chronoTargetSec = targetMin * 60;
  const chronoPct =
    chronoTargetSec > 0 ? Math.min(100, Math.round((elapsedSec / chronoTargetSec) * 100)) : 0;
  const chronoWarn = chronoTargetSec > 0 && elapsedSec >= chronoTargetSec * 0.85 && elapsedSec <= chronoTargetSec;
  const chronoOver = chronoTargetSec > 0 && elapsedSec > chronoTargetSec;

  // Tâches progress
  const tachesDone = taches.filter((t) => Number(t.fait) === 1).length;
  const tachesPct = taches.length > 0 ? Math.round((tachesDone / taches.length) * 100) : 0;

  const handleSaveInfos = (e: FormEvent) => {
    e.preventDefault();
    saveInfos({
      titre,
      date_soutenance: dateSout,
      lieu,
      jury,
      duree_min: dureeMin,
    });
  };

  const handleAddPlan = async (e: FormEvent) => {
    e.preventDefault();
    if (!planTitre.trim()) return;
    if (await addPlan(planTitre.trim(), Number(planMinutes))) {
      setPlanTitre('');
      setPlanMinutes('3');
    }
  };

  const handleAddQuestion = async (e: FormEvent) => {
    e.preventDefault();
    if (!qText.trim()) return;
    if (await addQuestion(qText.trim(), qReponse.trim())) {
      setQText('');
      setQReponse('');
    }
  };

  const handleEditQuestionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingQ || !editQText.trim()) return;
    if (await editQuestion(editingQ.id, editQText.trim(), editQResp.trim())) {
      setEditingQ(null);
    }
  };

  const handleAddTache = async (e: FormEvent) => {
    e.preventDefault();
    if (!tacheTexte.trim()) return;
    if (await addTache(tacheTexte.trim())) {
      setTacheTexte('');
    }
  };

  const allQuestionsOpen = questions.length > 0 && questions.every((q) => openQuestionIds.has(q.id));

  return (
    <div className="mx-auto max-w-[1180px] px-4 sm:px-6 py-8 pb-16 space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)]">
          Soutenance
        </h1>
        <p className="mt-1.5 text-[var(--ink-soft)] max-w-[54ch]">
          Organisez votre mémoire, chronométrez votre exposé et anticipez les questions du jury.
        </p>
      </div>

      {/* Bannière compte à rebours */}
      <section className="glar-hero-surface bm-hero-panel text-white px-6 py-7 sm:px-8 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto] items-center gap-6">
        <div>
          <p className="text-sm font-semibold text-[#9fc4bb] break-words">
            {infos?.titre || 'Sujet de mémoire à renseigner'}
          </p>
          <p className="mt-1 font-display font-extrabold text-4xl sm:text-6xl leading-none tracking-tight text-[var(--gold)] tabular-nums">
            {bigCountdown}
          </p>
          <p className="mt-2 text-sm text-[#c3dcd5] capitalize">{subCountdown}</p>
        </div>

        {targetMs && targetMs > nowMs && (
          <dl className="grid grid-cols-4 gap-2 sm:flex sm:gap-3 m-0 w-full md:w-auto">
            {[
              { label: 'Jours', val: cDays },
              { label: 'Heures', val: cHours },
              { label: 'Min', val: cMins },
              { label: 'Sec', val: cSecs },
            ].map((u) => (
              <div
                key={u.label}
                className="sm:w-20 rounded-xl border border-[#ecc04c]/30 bg-[#051b18]/75 py-2.5 px-1.5 sm:px-2 text-center shadow-inner"
              >
                <dt className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#9fc4bb]">
                  {u.label}
                </dt>
                <dd className="mt-0.5 font-display text-xl sm:text-2xl font-bold leading-none text-white tabular-nums">
                  {String(u.val).padStart(2, '0')}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {(infos?.lieu || infos?.jury || infos?.duree_min) && (
          <ul className="md:col-span-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-[#dcebe7] pt-3 border-t border-white/15">
            {infos.lieu && (
              <li>
                <span className="font-semibold text-[var(--gold)] mr-1.5">Lieu :</span>
                {infos.lieu}
              </li>
            )}
            {infos.jury && (
              <li>
                <span className="font-semibold text-[var(--gold)] mr-1.5">Jury :</span>
                {infos.jury}
              </li>
            )}
            {infos.duree_min && (
              <li className="tabular-nums">
                <span className="font-semibold text-[var(--gold)] mr-1.5">Durée prévue :</span>
                {infos.duree_min} min
              </li>
            )}
          </ul>
        )}
      </section>

      {/* Informations de soutenance */}
      <section className="bm-section-card">
        <div className="flex items-center gap-3 px-6 py-4 border-b border-[var(--line)]">
          <span className="bm-pillar-crest grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--gold)]">
            <CalendarClock className="h-4 w-4" />
          </span>
          <h2 className="font-display text-xl font-bold text-[var(--ink)]">Informations de la soutenance</h2>
        </div>
        <form onSubmit={handleSaveInfos} className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="sout-titre" className="block text-sm font-semibold">
              Thème / titre du mémoire
            </label>
            <input
              id="sout-titre"
              type="text"
              maxLength={200}
              className="glar-input"
              placeholder="ex : Conception et déploiement d'une architecture sécurisée…"
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sout-date" className="block text-sm font-semibold">
              Date et heure
            </label>
            <input
              id="sout-date"
              type="datetime-local"
              className="glar-input"
              value={dateSout}
              onChange={(e) => setDateSout(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sout-duree" className="block text-sm font-semibold">
              Durée de l&apos;exposé (minutes)
            </label>
            <input
              id="sout-duree"
              type="number"
              min={1}
              max={300}
              className="glar-input tabular-nums"
              placeholder="ex : 15"
              value={dureeMin}
              onChange={(e) => setDureeMin(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sout-lieu" className="block text-sm font-semibold">
              Salle ou lieu
            </label>
            <input
              id="sout-lieu"
              type="text"
              maxLength={150}
              className="glar-input"
              placeholder="ex : Amphithéâtre ESTM"
              value={lieu}
              onChange={(e) => setLieu(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sout-jury" className="block text-sm font-semibold">
              Membres du jury / encadrant
            </label>
            <input
              id="sout-jury"
              type="text"
              maxLength={300}
              className="glar-input"
              placeholder="ex : Pr. Diop, Dr. Ndiaye…"
              value={jury}
              onChange={(e) => setJury(e.target.value)}
            />
          </div>

          <div className="md:col-span-2 flex justify-end pt-2">
            <button type="submit" disabled={busy} className="glar-btn glar-btn-primary">
              Enregistrer les informations
            </button>
          </div>
        </form>
      </section>

      {/* Plan de l'exposé & Chronomètre */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <section className="bm-section-card">
          <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-[var(--line)]">
            <div className="flex items-center gap-3">
              <span className="bm-pillar-crest grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--gold)]">
                <ListOrdered className="h-4 w-4" />
              </span>
              <h2 className="font-display text-xl font-bold text-[var(--ink)]">Plan de l&apos;exposé</h2>
            </div>
            <span className="text-sm text-[var(--ink-soft)] tabular-nums">
              {planTotalMin} min{targetMin > 0 ? ` / ${targetMin} min` : ''}
            </span>
          </div>

          <div className="p-6 space-y-5">
            {targetMin > 0 && (
              <div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[var(--line-soft)]">
                  <span
                    className={`block h-full rounded-full transition-all ${
                      planOver
                        ? 'bg-[var(--rouge)]'
                        : planFull
                          ? 'bg-[var(--vert)]'
                          : 'bg-[var(--brand)]'
                    }`}
                    style={{ width: `${planPct}%` }}
                  />
                </div>
                <p
                  className={`mt-1.5 text-sm tabular-nums ${
                    planOver ? 'text-[var(--rouge-ink)] font-semibold' : 'text-[var(--ink-soft)]'
                  }`}
                >
                  {planOver
                    ? `Attention : votre plan dépasse de ${planTotalMin - targetMin} min la durée prévue.`
                    : `${planTotalMin} minute(s) planifiée(s) sur ${targetMin}.`}
                </p>
              </div>
            )}

            {plan.length === 0 ? (
              <div className="bm-dropzone p-6 text-center space-y-3">
                <p className="text-sm text-[var(--ink-soft)]">
                  Découpez votre présentation en étapes minutées.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={seedPlan}
                  className="glar-btn glar-btn-outline glar-btn-sm"
                >
                  <Sparkles className="h-4 w-4" />
                  Proposer un plan type (15 min)
                </button>
              </div>
            ) : (
              <ol className="glar-plan divide-y divide-[var(--line-soft)]">
                {plan.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 py-2.5 first:pt-0">
                    <span className="flex-1 min-w-0 font-semibold text-[var(--ink)] break-words">
                      {item.titre}
                    </span>
                    <span className="text-sm font-medium text-[var(--ink-soft)] tabular-nums">
                      {item.minutes} min
                    </span>
                    <button
                      type="button"
                      aria-label={`Supprimer ${item.titre}`}
                      onClick={() => deletePlan(item.id)}
                      className="p-1.5 rounded-lg text-[var(--mute)] hover:bg-[var(--rouge-tint)] hover:text-[var(--rouge-ink)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ol>
            )}

            <form
              onSubmit={handleAddPlan}
              className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_6.5rem_auto] gap-2.5 items-end pt-4 border-t border-[var(--line-soft)]"
            >
              <div className="space-y-1">
                <label htmlFor="plan-titre" className="block text-xs font-semibold text-[var(--ink-soft)]">
                  Étape
                </label>
                <input
                  id="plan-titre"
                  type="text"
                  required
                  maxLength={150}
                  className="glar-input"
                  placeholder="ex : Démonstration"
                  value={planTitre}
                  onChange={(e) => setPlanTitre(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="plan-min" className="block text-xs font-semibold text-[var(--ink-soft)]">
                  Min
                </label>
                <input
                  id="plan-min"
                  type="number"
                  required
                  min={1}
                  max={180}
                  className="glar-input tabular-nums"
                  value={planMinutes}
                  onChange={(e) => setPlanMinutes(e.target.value)}
                />
              </div>
              <button type="submit" disabled={busy} className="glar-btn glar-btn-primary h-[44px]">
                <Plus className="h-4 w-4" />
                Ajouter
              </button>
            </form>
          </div>
        </section>

        {/* Chronomètre de répétition */}
        <section className="bm-section-card">
          <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-[var(--line)]">
            <div className="flex items-center gap-3">
              <span className="bm-pillar-crest grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--gold)]">
                <Timer className="h-4 w-4" />
              </span>
              <h2 className="font-display text-xl font-bold text-[var(--ink)]">Répétition chronométrée</h2>
            </div>
            {targetMin > 0 && (
              <span className="text-sm text-[var(--ink-soft)] tabular-nums">Objectif : {targetMin} min</span>
            )}
          </div>

          <div className="p-6 space-y-4">
            <div className="bm-chrono-bezel px-4 sm:px-5 py-4 sm:py-5 flex flex-wrap items-center justify-between gap-3">
              <div className="font-mono-num font-bold text-3xl sm:text-5xl leading-none tracking-tight text-[var(--gold)] tabular-nums">
                {formatChrono(elapsedSec)}
              </div>
              <div className="text-right text-xs text-[#9fc4bb] tabular-nums">
                <span className="block font-semibold text-white">
                  {running ? 'En cours' : elapsedSec > 0 ? 'En pause' : 'Prêt'}
                </span>
                {targetMin > 0 && <span>Cible {targetMin}:00</span>}
              </div>
            </div>

            {chronoTargetSec > 0 && (
              <div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[var(--line-soft)]">
                  <span
                    className={`block h-full rounded-full transition-all ${
                      chronoOver
                        ? 'bg-[var(--rouge)]'
                        : chronoWarn
                          ? 'bg-[var(--ambre)]'
                          : 'bg-[var(--brand)]'
                    }`}
                    style={{ width: `${chronoPct}%` }}
                  />
                </div>
                <p
                  className={`mt-1.5 text-sm tabular-nums ${
                    chronoOver
                      ? 'text-[var(--rouge-ink)] font-semibold'
                      : chronoWarn
                        ? 'text-[var(--ambre-ink)] font-semibold'
                        : 'text-[var(--ink-soft)]'
                  }`}
                >
                  {chronoOver
                    ? 'Temps dépassé ! Accélérez la conclusion.'
                    : chronoWarn
                      ? 'Dernières minutes — préparez votre conclusion.'
                      : 'Répétez votre discours à voix haute.'}
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              {!running ? (
                <button
                  type="button"
                  onClick={() => setRunning(true)}
                  className="glar-btn glar-btn-primary"
                >
                  <Play className="h-4 w-4" />
                  {elapsedSec > 0 ? 'Reprendre' : 'Démarrer'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setRunning(false)}
                  className="glar-btn glar-btn-outline"
                >
                  <Pause className="h-4 w-4" />
                  Pause
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setElapsedSec(0);
                }}
                className="glar-btn glar-btn-ghost"
              >
                <RotateCcw className="h-4 w-4" />
                Réinitialiser
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Questions du jury */}
      <section className="bm-section-card">
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-[var(--line)]">
          <div className="flex items-center gap-3">
            <span className="bm-pillar-crest grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--gold)]">
              <HelpCircle className="h-4 w-4" />
            </span>
            <h2 className="font-display text-xl font-bold text-[var(--ink)]">Questions probables du jury</h2>
            <span className="text-sm text-[var(--ink-soft)] tabular-nums">· {questions.length}</span>
          </div>

          {questions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (allQuestionsOpen) {
                  setOpenQuestionIds(new Set());
                } else {
                  setOpenQuestionIds(new Set(questions.map((q) => q.id)));
                }
              }}
              className="glar-btn glar-btn-outline glar-btn-sm"
            >
              {allQuestionsOpen ? 'Tout fermer' : 'Tout ouvrir'}
            </button>
          )}
        </div>

        <div className="p-6 space-y-5">
          {questions.length === 0 ? (
            <p className="text-sm text-[var(--ink-soft)]">
              Listez ici les questions que le jury pourrait vous poser sur vos choix techniques, limites ou sécurité.
            </p>
          ) : (
            <div className="space-y-2.5">
              {questions.map((q) => {
                const isOpen = openQuestionIds.has(q.id);
                return (
                  <div
                    key={q.id}
                    className={`rounded-xl border border-[var(--line)] ${
                      isOpen ? 'bg-white' : 'bg-[#fbfcfc]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setOpenQuestionIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(q.id)) next.delete(q.id);
                          else next.add(q.id);
                          return next;
                        });
                      }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left font-display font-bold text-[var(--ink)] hover:text-[var(--brand)] cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="h-2 w-2 rounded-full bg-[var(--brand)] shrink-0" aria-hidden="true" />
                        <span className="break-words">{q.question}</span>
                      </span>
                      <span className="text-xs font-sans font-semibold text-[var(--mute)] shrink-0">
                        {isOpen ? 'Masquer' : 'Voir réponse'}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-3.5 pt-1 border-t border-[var(--line-soft)] space-y-3">
                        {q.reponse ? (
                          <p className="text-sm text-[var(--ink-soft)] whitespace-pre-line break-words max-w-[68ch]">
                            {q.reponse}
                          </p>
                        ) : (
                          <p className="text-sm italic text-[var(--mute)]">Aucune réponse préparée.</p>
                        )}
                        <div className="flex justify-end gap-1 pt-2 border-t border-[var(--line-soft)]">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQ(q);
                              setEditQText(q.question);
                              setEditQResp(q.reponse);
                            }}
                            className="glar-btn glar-btn-ghost glar-btn-sm"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Modifier
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm('Supprimer cette question ?')) {
                                deleteQuestion(q.id);
                              }
                            }}
                            className="glar-btn glar-btn-danger glar-btn-sm"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Supprimer
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <form
            onSubmit={handleAddQuestion}
            className="bm-dropzone p-4 space-y-3"
          >
            <p className="font-semibold text-[var(--ink)]">Ajouter une question</p>
            <div className="space-y-1.5">
              <label htmlFor="new-q-text" className="block text-sm font-semibold">
                Question
              </label>
              <input
                id="new-q-text"
                type="text"
                required
                maxLength={300}
                className="glar-input"
                placeholder="ex : Pourquoi avoir choisi cette architecture ?"
                value={qText}
                onChange={(e) => setQText(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="new-q-resp" className="block text-sm font-semibold">
                Éléments de réponse (facultatif)
              </label>
              <textarea
                id="new-q-resp"
                maxLength={4000}
                className="glar-input"
                placeholder="Arguments clés, chiffres, compromis techniques…"
                value={qReponse}
                onChange={(e) => setQReponse(e.target.value)}
              />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={busy} className="glar-btn glar-btn-primary">
                <Plus className="h-4 w-4" />
                Ajouter la question
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Checklist avant le jour J */}
      <section className="bm-section-card">
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-[var(--line)]">
          <div className="flex items-center gap-3">
            <span className="bm-pillar-crest grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--gold)]">
              <CheckSquare className="h-4 w-4" />
            </span>
            <h2 className="font-display text-xl font-bold text-[var(--ink)]">Liste de préparation</h2>
          </div>
          <span className="text-sm text-[var(--ink-soft)] tabular-nums">
            {tachesDone} / {taches.length} ({tachesPct} %)
          </span>
        </div>

        <div className="p-6 space-y-5">
          {taches.length > 0 && (
            <div className="h-2.5 overflow-hidden rounded-full bg-[var(--line-soft)]">
              <span
                className="block h-full rounded-full bg-[var(--vert)] transition-all"
                style={{ width: `${tachesPct}%` }}
              />
            </div>
          )}

          {taches.length === 0 ? (
            <div className="bm-dropzone p-6 text-center space-y-3">
              <p className="text-sm text-[var(--ink-soft)]">
                Votre liste de contrôle est vide.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={seedTaches}
                className="glar-btn glar-btn-outline glar-btn-sm"
              >
                <Sparkles className="h-4 w-4" />
                Proposer une liste type
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--line-soft)]">
              {taches.map((t) => {
                const done = Number(t.fait) === 1;
                return (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                    <label className="flex items-start gap-3 flex-1 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={(e) => toggleTache(t.id, e.target.checked)}
                        className="mt-1 h-5 w-5 shrink-0 accent-[var(--brand)] cursor-pointer"
                      />
                      <span
                        className={`break-words ${
                          done ? 'line-through text-[var(--mute)]' : 'text-[var(--ink)]'
                        }`}
                      >
                        {t.texte}
                      </span>
                    </label>
                    <button
                      type="button"
                      aria-label={`Supprimer ${t.texte}`}
                      onClick={() => deleteTache(t.id)}
                      className="p-1.5 rounded-lg text-[var(--mute)] hover:bg-[var(--rouge-tint)] hover:text-[var(--rouge-ink)] cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <form
            onSubmit={handleAddTache}
            className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2.5 items-end pt-4 border-t border-[var(--line-soft)]"
          >
            <div className="space-y-1">
              <label htmlFor="new-tache-input" className="block text-xs font-semibold text-[var(--ink-soft)]">
                Nouvelle tâche
              </label>
              <input
                id="new-tache-input"
                type="text"
                required
                maxLength={200}
                className="glar-input"
                placeholder="ex : Tester le vidéoprojecteur en salle"
                value={tacheTexte}
                onChange={(e) => setTacheTexte(e.target.value)}
              />
            </div>
            <button type="submit" disabled={busy} className="glar-btn glar-btn-primary h-[44px]">
              <Plus className="h-4 w-4" />
              Ajouter
            </button>
          </form>
        </div>
      </section>

      <Modal open={Boolean(editingQ)} onClose={() => setEditingQ(null)} title="Modifier la question" wide>
        <form onSubmit={handleEditQuestionSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="edit-q-text" className="block text-sm font-semibold">
              Question
            </label>
            <input
              id="edit-q-text"
              type="text"
              required
              maxLength={300}
              className="glar-input"
              value={editQText}
              onChange={(e) => setEditQText(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="edit-q-resp" className="block text-sm font-semibold">
              Réponse préparée
            </label>
            <textarea
              id="edit-q-resp"
              maxLength={4000}
              rows={6}
              className="glar-input"
              value={editQResp}
              onChange={(e) => setEditQResp(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingQ(null)} className="glar-btn glar-btn-ghost">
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
