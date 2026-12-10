import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  Layers,
  Lock,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePWAInstall } from '../../controllers/usePWAInstall';
import { ApiError, api } from '../../models/apiClient';
import type { DedicationContent, Portail, User } from '../../models/types';
import { BmPlusLogo } from '../components/BmPlusLogo';
import { OfflineIndicator } from '../components/OfflineIndicator';
import { PWAInstallButton } from '../components/PWAInstallButton';

const HERO_SLIDES = [
  {
    src: '/assets/aistudio/LSED_620c36d1.png',
    alt: 'Dédicace, photo LSED',
    label: 'Lycée Scientifique d’Excellence de Diourbel — LSED',
  },
  {
    src: '/assets/aistudio/EMS_98103a79.png',
    alt: 'Dédicace, photo EMS',
    label: 'École Militaire de Santé — EMS',
  },
  {
    src: '/assets/aistudio/PMS_6de7d38c.png',
    alt: 'Dédicace, photo PMS',
    label: 'Prytanée Militaire de Saint-Louis — PMS',
  },
  {
    src: '/assets/aistudio/EPT_6a6b84f9.png',
    alt: 'Dédicace, photo EPT',
    label: 'École Polytechnique de Thiès — EPT',
  },
];

const SCHOOLS = [
  { name: 'ESTM', full: 'École Supérieure de Technologie et de Management', src: '/assets/aistudio/ESTM_79887b51.png' },
  { name: 'PMS', full: 'Prytanée Militaire de Saint-Louis', src: '/assets/aistudio/AB_907d218d.png' },
  { name: 'EPT', full: 'École Polytechnique de Thiès', src: '/assets/aistudio/EPT1_b72565f3.png' },
  { name: 'EMS', full: 'École Militaire de Santé', src: '/assets/aistudio/EMS1_fbe57850.png' },
  { name: 'LSED', full: "Lycée Scientifique d'Excellence", src: '/assets/aistudio/LSED1_50fc8d20.png' },
];

const CAPABILITIES = [
  {
    num: '01',
    title: 'Portails multi-filières',
    desc: 'Créez un espace sur mesure pour votre branche : Licence, Master, BTS, prépa ou concours.',
    meta: 'Licence · Master · Prépa',
    accent: 'linear-gradient(90deg, var(--vert), #108068)',
    icon: Layers,
  },
  {
    num: '02',
    title: 'Cours, vidéos & notes',
    desc: 'Centralisez vos PDF, fiches de synthèse et vidéos de révision par semestre et par UE.',
    meta: 'PDF · Fiches · Vidéos',
    accent: 'linear-gradient(90deg, var(--ambre), var(--gold))',
    icon: BookOpenCheck,
  },
  {
    num: '03',
    title: 'Soutenance & mode hors-ligne',
    desc: 'Structurez votre oral, préparez les questions du jury et révisez même sans connexion.',
    meta: 'Oral · Jury · PWA',
    accent: 'linear-gradient(90deg, var(--rouge), #e06a4f)',
    icon: GraduationCap,
  },
];

type AuthTab = 'login' | 'register' | 'verify' | 'forgot';

export function AuthView({
  installed,
  onSessionReady,
}: {
  installed: boolean;
  onSessionReady: (
    user: User,
    token: string,
    nextView?: 'programme' | 'admin',
    initialPortails?: Portail[]
  ) => void;
}) {
  const { isInstalled: pwaInstalled } = usePWAInstall();
  const [slideIdx, setSlideIdx] = useState(0);
  const [tab, setTab] = useState<AuthTab>('login');
  const [showPwd, setShowPwd] = useState(false);

  // Dedication state
  const [dedicationStep, setDedicationStep] = useState<'hint' | 'password' | 'unlocked'>('hint');
  const [dedicationData, setDedicationData] = useState<DedicationContent | null>(null);
  const [secretInput, setSecretInput] = useState('');
  const [secretError, setSecretError] = useState(false);
  const [shaking, setShaking] = useState(false);
  const secretInputRef = useRef<HTMLInputElement | null>(null);

  // Forms state
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [seedStarter, setSeedStarter] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [recoveryCodeDisplay, setRecoveryCodeDisplay] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Email verification state
  const [pendingEmail, setPendingEmail] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [emailDelivery, setEmailDelivery] = useState<'smtp' | 'preview'>('smtp');
  const [previewCode, setPreviewCode] = useState('');
  const [verifiedSession, setVerifiedSession] = useState<{
    user: User;
    token: string;
    portails: Portail[];
  } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) return;
    const timer = setInterval(() => {
      setSlideIdx((i) => (i + 1) % HERO_SLIDES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    api
      .dedicationStatus()
      .then((res) => {
        if (res.ok) {
          setDedicationData(res);
          setDedicationStep('unlocked');
        }
      })
      .catch(() => {
        // ignore
      });
  }, []);

  const switchAuthTab = (next: AuthTab) => {
    setTab(next);
    setError('');
    setSuccess('');
    setPassword('');
    setPasswordConfirm('');
    setShowPwd(false);
    if (next !== 'verify') {
      setVerifiedSession(null);
    }
  };

  const handleInstallAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.installAdmin({
        username: username.trim(),
        email: email.trim() || undefined,
        password,
        passwordConfirm,
        seedStarter,
      });
      setRecoveryCodeDisplay(res.recoveryCode);
      onSessionReady(res.user, res.token, 'admin', res.portails);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const res = await api.login({ username: username.trim(), password });
      onSessionReady(res.user, res.token, 'programme', res.portails);
    } catch (err) {
      if (err instanceof ApiError && err.data?.requiresVerification && typeof err.data.email === 'string') {
        setPendingEmail(err.data.email);
        setVerificationCode('');
        setPreviewCode('');
        setEmailDelivery('smtp');
        setVerifiedSession(null);
        setTab('verify');
        setError(err.message);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setRecoveryCodeDisplay('');
    setVerifiedSession(null);
    setBusy(true);
    try {
      const res = await api.register({
        username: username.trim(),
        email: email.trim(),
        password,
        passwordConfirm,
        seedStarter,
      });
      setPendingEmail(res.email);
      setEmailDelivery(res.emailDelivery);
      setPreviewCode(res.previewCode || '');
      setVerificationCode('');
      setSuccess(res.message);
      setTab('verify');
      setPassword('');
      setPasswordConfirm('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmail = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const res = await api.verifyEmail({
        email: pendingEmail,
        code: verificationCode.trim(),
      });
      setRecoveryCodeDisplay(res.recoveryCode);
      setVerifiedSession({
        user: res.user,
        token: res.token,
        portails: res.portails,
      });
      setPreviewCode('');
      setSuccess(res.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleResendCode = async () => {
    if (!pendingEmail) return;
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const res = await api.resendVerificationCode(pendingEmail);
      setEmailDelivery(res.emailDelivery);
      setPreviewCode(res.previewCode || '');
      setSuccess(res.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setRecoveryCodeDisplay('');
    setBusy(true);
    try {
      const res = await api.resetPassword({
        username: username.trim(),
        code: recoveryInput.trim(),
        password,
        passwordConfirm,
      });
      setRecoveryCodeDisplay(res.recoveryCode);
      setSuccess(res.message);
      setTab('login');
      setPassword('');
      setPasswordConfirm('');
      setRecoveryInput('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDedicationSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSecretError(false);
    try {
      const res = await api.unlockDedication(secretInput.trim());
      if (res.ok) {
        setDedicationData(res);
        setDedicationStep('unlocked');
        setSecretInput('');
      }
    } catch {
      setSecretError(true);
      setShaking(true);
      setSecretInput('');
      secretInputRef.current?.focus();
      setTimeout(() => setShaking(false), 420);
    }
  };

  const handleLockDedication = async () => {
    await api.lockDedication().catch(() => {});
    setDedicationData(null);
    setDedicationStep('hint');
  };

  const copyRecovery = async () => {
    if (!recoveryCodeDisplay) return;
    try {
      await navigator.clipboard.writeText(recoveryCodeDisplay);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // fallback ignore
    }
  };

  const currentSlide = HERO_SLIDES[slideIdx];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--paper)] text-[var(--ink)]">
      <OfflineIndicator />

      {/* ====================================================================
          PARTIE HAUTE : Vitrine Émeraude, Logo BM+ & Images primaires
         ==================================================================== */}
      <section className="glar-hero-surface relative text-white pb-16 sm:pb-20">
        <div
          className="h-1.5 w-full"
          style={{
            background:
              'linear-gradient(90deg, var(--vert) 0 33.33%, var(--ambre) 33.33% 66.66%, var(--rouge) 66.66% 100%)',
          }}
          aria-hidden="true"
        />

        <div className="mx-auto max-w-[1140px] px-4 sm:px-8 pt-6 sm:pt-7">
          {/* Top Bar : 3 zones épurées (Logo BM+ · Liens · CTA principal) */}
          <header className="flex items-center justify-between gap-3 sm:gap-8">
            <a href="#top" id="top" className="shrink-0 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--gold)] rounded-xl">
              <BmPlusLogo size="md" tone="light" />
            </a>

            <nav
              aria-label="Navigation d'accueil"
              className="hidden md:flex items-center gap-6 lg:gap-7 text-sm font-medium text-[#c8e0da]"
            >
              <a
                href="#apercu"
                className="whitespace-nowrap shrink-0 hover:text-white hover:underline underline-offset-4 transition-colors"
              >
                Aperçu
              </a>
              <a
                href="#ecoles"
                className="whitespace-nowrap shrink-0 hover:text-white hover:underline underline-offset-4 transition-colors"
              >
                Établissements
              </a>
              <a
                href="#methode"
                className="whitespace-nowrap shrink-0 hover:text-white hover:underline underline-offset-4 transition-colors"
              >
                Fonctionnalités
              </a>
              <a
                href="#espace-acces"
                className="whitespace-nowrap shrink-0 hover:text-white hover:underline underline-offset-4 transition-colors"
              >
                Connexion
              </a>
            </nav>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <a
                href="#espace-acces"
                className="inline-flex items-center gap-1.5 sm:gap-2 rounded-xl bg-[var(--gold)] px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-bold text-[#051b18] shadow-md hover:bg-[#f2cc63] transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
              >
                <span>{installed ? 'Accéder à mon espace' : 'Installer BM+'}</span>
                <ArrowDown className="h-3.5 w-3.5 shrink-0" />
              </a>
            </div>
          </header>

          {/* Titre éditorial multi-filières */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="mt-10 sm:mt-14 text-center max-w-3xl mx-auto space-y-4"
          >
            <h1
              className="font-display font-extrabold leading-[1.05] tracking-tight text-white text-balance"
              style={{ fontSize: 'clamp(2.15rem, 4.4vw, 3.6rem)' }}
            >
              Vos révisions <span className="text-[var(--gold)]">de la L1 au M2</span>, et vos portails sur mesure.
            </h1>
            <p className="text-sm sm:text-base text-[#cde2dc] max-w-[58ch] mx-auto leading-relaxed">
              Une plateforme pensée pour toutes les filières et promotions. Créez votre Portail, organisez vos semestres, UE, supports de cours, vidéos et préparez votre soutenance.
            </p>
          </motion.div>

          {/* Grand Carrousel Panoramique (images primaires conservées) */}
          <motion.section
            id="apercu"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="mt-9 relative mx-auto max-w-[1000px] overflow-hidden rounded-2xl sm:rounded-3xl aspect-[16/10] sm:aspect-[16/9] bg-[#031411] border border-white/15 bm-showcase-frame"
            aria-roledescription="carrousel"
            aria-label="Dédicace d'excellence"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={currentSlide.src}
                initial={{ opacity: 0, scale: 1.02 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
                className="absolute inset-0"
              >
                <img
                  src={currentSlide.src}
                  alt={currentSlide.alt}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </motion.div>
            </AnimatePresence>

            <button
              type="button"
              onClick={() => setSlideIdx((i) => (i - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
              aria-label="Photo précédente"
              className="absolute left-2.5 sm:left-5 top-[42%] sm:top-1/2 -translate-y-1/2 grid place-items-center h-10 w-10 sm:h-11 sm:w-11 rounded-full border border-white/25 bg-[#041613]/75 backdrop-blur-sm hover:bg-[#041613]/95 hover:border-[var(--gold)]/60 text-white cursor-pointer transition-all"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((i) => (i + 1) % HERO_SLIDES.length)}
              aria-label="Photo suivante"
              className="absolute right-2.5 sm:right-5 top-[42%] sm:top-1/2 -translate-y-1/2 grid place-items-center h-10 w-10 sm:h-11 sm:w-11 rounded-full border border-white/25 bg-[#041613]/75 backdrop-blur-sm hover:bg-[#041613]/95 hover:border-[var(--gold)]/60 text-white cursor-pointer transition-all"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            <div
              className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2.5 sm:gap-4 px-4 pb-3.5 pt-16 sm:px-8 sm:pb-6 sm:pt-20"
              style={{
                background:
                  'linear-gradient(to top, rgba(3, 18, 15, 0.94) 0%, rgba(3, 18, 15, 0.56) 58%, transparent 100%)',
              }}
            >
              <div className="min-w-0">
                <span className="block text-[11px] sm:text-xs font-semibold tracking-wider text-[var(--gold)]">
                  Dédicace d&apos;excellence
                </span>
                <span className="block font-display text-sm sm:text-xl font-bold text-white mt-0.5 leading-snug">
                  {currentSlide.label}
                </span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono-num text-xs text-white/75 tabular-nums">
                  {String(slideIdx + 1).padStart(2, '0')} / {String(HERO_SLIDES.length).padStart(2, '0')}
                </span>
                <div className="flex items-center gap-1.5">
                  {HERO_SLIDES.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSlideIdx(idx)}
                      aria-label={`Photo ${idx + 1}`}
                      aria-current={idx === slideIdx ? 'true' : undefined}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === slideIdx ? 'w-7 bg-[var(--gold)]' : 'w-2 bg-white/45 hover:bg-white/75'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </motion.section>

          {/* Établissements d'honneur (images primaires conservées) */}
          <div id="ecoles" className="mt-10 max-w-[540px] mx-auto text-center">
            <p className="text-xs font-semibold tracking-wider text-[#9fc4bb] mb-5">
              Établissements d&apos;honneur
            </p>
            <div className="flex flex-wrap justify-center gap-x-5 gap-y-4 sm:grid sm:grid-cols-5 sm:gap-6">
              {SCHOOLS.map((school, idx) => (
                <div
                  key={school.name}
                  title={school.full}
                  className="glar-school grid justify-items-center gap-2 min-w-[64px]"
                  style={{ ['--i' as string]: idx }}
                >
                  <div className="glar-school-img h-14 w-14 sm:h-[68px] sm:w-[68px] overflow-hidden rounded-full border-2 border-white/35 bg-[#06201c] shadow-lg">
                    <img
                      src={school.src}
                      alt={school.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-[center_20%]"
                    />
                  </div>
                  <span className="text-xs font-semibold tracking-wide text-[#cde2dc] transition-colors">
                    {school.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          BANDEAU ARCHITECTURAL DE FONCTIONNALITÉS (Multi-branches)
         ==================================================================== */}
      <section id="methode" className="bm-capabilities-band border-b border-[var(--line)]">
        <div
          className="h-px w-full"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(236, 192, 76, 0.55) 50%, transparent 100%)',
          }}
          aria-hidden="true"
        />
        <div className="mx-auto max-w-[1060px] px-4 sm:px-8 py-9 sm:py-11">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
            {CAPABILITIES.map((cap, idx) => {
              const Icon = cap.icon;
              return (
                <motion.article
                  key={cap.num}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.42, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="bm-pillar-card flex flex-col justify-between p-6"
                  style={{ ['--pillar-accent' as string]: cap.accent }}
                >
                  {/* Filigrane architectural en arrière-plan */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute top-3.5 right-4 font-display text-5xl font-extrabold leading-none tracking-tighter text-[#0c5848]/[0.06]"
                  >
                    {cap.num}
                  </span>

                  <div className="space-y-4">
                    <div className="flex items-center gap-3.5">
                      <span className="bm-pillar-crest grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[var(--gold)]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <span className="font-mono-num block text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--brand)]">
                          Pilier {cap.num}
                        </span>
                        <h2 className="font-display text-[17px] font-bold leading-snug text-[var(--ink)]">
                          {cap.title}
                        </h2>
                      </div>
                    </div>

                    <p className="text-sm text-[var(--ink-soft)] leading-relaxed">{cap.desc}</p>
                  </div>

                  <div className="mt-5 pt-3.5 border-t border-[var(--line-soft)] flex items-center justify-between text-[11px] font-medium tracking-wide text-[var(--mute)]">
                    <span>{cap.meta}</span>
                    <span
                      className="h-1.5 w-6 rounded-full"
                      style={{ background: cap.accent }}
                      aria-hidden="true"
                    />
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ====================================================================
          PARTIE BASSE (SOUS LES IMAGES QUI DÉFILENT) : Formulaire & Dédicace
         ==================================================================== */}
      <main id="espace-acces" className="relative z-10 flex-1 px-4 sm:px-8 pt-10 pb-16">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto max-w-[1060px] grid grid-cols-1 lg:grid-cols-[1.28fr_0.82fr] gap-7 items-start"
        >
          {/* Carte principale : Connexion / Inscription / Vérification / Installation Admin */}
          <div className="glar-card-elevated p-6 sm:p-9">
            {!installed ? (
              <div className="space-y-5">
                <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[var(--brand)]">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Installation initiale de la plateforme</span>
                </div>
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
                    Installer le compte Administrateur
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--ink-soft)]">
                    Créez le compte administrateur principal pour superviser tous les comptes et démarrer BM+.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-[#f0c2ba] bg-[var(--rouge-tint)] px-3.5 py-3 text-sm text-[var(--rouge-ink)]"
                  >
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleInstallAdmin} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="admin-user" className="block text-sm font-semibold">
                      Identifiant administrateur
                    </label>
                    <input
                      id="admin-user"
                      type="text"
                      required
                      minLength={3}
                      maxLength={30}
                      autoCapitalize="none"
                      autoCorrect="off"
                      className="glar-input"
                      placeholder="ex : admin"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="admin-email" className="block text-sm font-semibold">
                      Adresse e-mail administrateur (optionnel)
                    </label>
                    <input
                      id="admin-email"
                      type="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      autoComplete="email"
                      className="glar-input"
                      placeholder="ex : admin@etablissement.sn"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="admin-pass" className="block text-sm font-semibold">
                      Mot de passe administrateur
                    </label>
                    <div className="relative">
                      <input
                        id="admin-pass"
                        type={showPwd ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={72}
                        autoComplete="new-password"
                        className="glar-input pr-11"
                        placeholder="8 caractères minimum, lettre + chiffre"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        aria-label={showPwd ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[var(--mute)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="admin-pass-confirm" className="block text-sm font-semibold">
                      Confirmer le mot de passe
                    </label>
                    <input
                      id="admin-pass-confirm"
                      type={showPwd ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={72}
                      autoComplete="new-password"
                      className="glar-input"
                      value={passwordConfirm}
                      onChange={(e) => setPasswordConfirm(e.target.value)}
                    />
                  </div>

                  <label className="flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)]/70 p-3.5 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={seedStarter}
                      onChange={(e) => setSeedStarter(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[var(--brand)]"
                    />
                    <span>
                      Précharger le portail modèle L3 GLAR (Semestres 5 &amp; 6 et supports de cours).
                    </span>
                  </label>

                  <button type="submit" disabled={busy} className="glar-btn glar-btn-primary w-full h-12 text-base">
                    {busy ? 'Installation en cours…' : 'Installer et ouvrir BM+'}
                  </button>
                </form>
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
                      Accéder à votre espace
                    </h2>
                    <p className="mt-1 text-sm text-[var(--ink-soft)]">
                      Connectez-vous à BM+ ou créez votre compte pour gérer vos portails par filière.
                    </p>
                  </div>
                </div>

                {(tab === 'login' || tab === 'register') && (
                  <div
                    className="grid grid-cols-2 gap-1 my-5 p-1 rounded-xl bg-[var(--line-soft)]"
                    role="tablist"
                    aria-label="Accès au compte"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tab === 'login'}
                      onClick={() => switchAuthTab('login')}
                      className={`h-10 rounded-lg text-sm font-semibold cursor-pointer transition-all whitespace-nowrap ${
                        tab === 'login'
                          ? 'bg-white text-[var(--ink)] shadow-xs'
                          : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                      }`}
                    >
                      Se connecter
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tab === 'register'}
                      onClick={() => switchAuthTab('register')}
                      className={`h-10 rounded-lg text-sm font-semibold cursor-pointer transition-all whitespace-nowrap ${
                        tab === 'register'
                          ? 'bg-white text-[var(--ink)] shadow-xs'
                          : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                      }`}
                    >
                      Créer un compte
                    </button>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-[#f0c2ba] bg-[var(--rouge-tint)] px-3.5 py-3 text-sm text-[var(--rouge-ink)] my-4"
                  >
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {success && (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-xl border border-[#b4dec8] bg-[var(--vert-tint)] px-3.5 py-3 text-sm text-[var(--vert-ink)] my-4"
                  >
                    <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>{success}</span>
                  </div>
                )}

                {recoveryCodeDisplay && (
                  <div
                    role="status"
                    className="my-4 rounded-xl border border-dashed border-[var(--ambre)] bg-[var(--ambre-tint)] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-[var(--ink)]">Votre code de récupération</p>
                      <button
                        type="button"
                        onClick={copyRecovery}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/80 px-2.5 py-1 text-xs font-semibold text-[var(--ink)] hover:bg-white cursor-pointer"
                      >
                        {copiedCode ? <Check className="h-3.5 w-3.5 text-[var(--vert)]" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedCode ? 'Copié' : 'Copier'}
                      </button>
                    </div>
                    <p className="font-mono-num font-bold text-xl tracking-wider text-[var(--ink)] select-all break-all">
                      {recoveryCodeDisplay}
                    </p>
                    <p className="text-xs text-[var(--ambre-ink)]">
                      Notez-le dans un endroit sûr. Il vous permettra de réinitialiser votre mot de passe en cas d&apos;oubli et ne sera plus affiché.
                    </p>
                    {verifiedSession && (
                      <button
                        type="button"
                        onClick={() =>
                          onSessionReady(
                            verifiedSession.user,
                            verifiedSession.token,
                            'programme',
                            verifiedSession.portails
                          )
                        }
                        className="glar-btn glar-btn-primary w-full h-11 text-sm"
                      >
                        Accéder à BM+
                      </button>
                    )}
                  </div>
                )}

                {tab === 'login' && (
                  <div>
                    <form onSubmit={handleLogin} className="space-y-4">
                      <div className="space-y-1.5">
                        <label htmlFor="login-username" className="block text-sm font-semibold">
                          Nom d&apos;utilisateur ou adresse e-mail
                        </label>
                        <input
                          id="login-username"
                          type="text"
                          required
                          autoCapitalize="none"
                          autoCorrect="off"
                          autoComplete="username"
                          className="glar-input"
                          placeholder="ex : babacar ou babacar@gmail.com"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="login-password" className="block text-sm font-semibold">
                          Mot de passe
                        </label>
                        <div className="relative">
                          <input
                            id="login-password"
                            type={showPwd ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            className="glar-input pr-11"
                            placeholder="Votre mot de passe"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPwd((v) => !v)}
                            aria-label={showPwd ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[var(--mute)] hover:text-[var(--ink)] cursor-pointer"
                          >
                            {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <button type="submit" disabled={busy} className="glar-btn glar-btn-primary w-full h-12 text-base">
                        {busy ? 'Connexion…' : 'Se connecter'}
                      </button>
                    </form>

                    <p className="mt-4 text-center text-sm">
                      <button
                        type="button"
                        onClick={() => switchAuthTab('forgot')}
                        className="font-semibold text-[var(--brand)] underline underline-offset-4 hover:text-[var(--brand-deep)] cursor-pointer"
                      >
                        Mot de passe oublié ?
                      </button>
                    </p>
                  </div>
                )}

                {tab === 'register' && (
                  <form onSubmit={handleRegister} className="space-y-4">
                    <div className="space-y-1.5">
                      <label htmlFor="register-username" className="block text-sm font-semibold">
                        Nom d&apos;utilisateur souhaité
                      </label>
                      <input
                        id="register-username"
                        type="text"
                        required
                        minLength={3}
                        maxLength={30}
                        autoCapitalize="none"
                        autoCorrect="off"
                        autoComplete="username"
                        className="glar-input"
                        placeholder="ex : babacar"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="register-email" className="block text-sm font-semibold">
                        Adresse e-mail valide
                      </label>
                      <input
                        id="register-email"
                        type="email"
                        required
                        autoCapitalize="none"
                        autoCorrect="off"
                        autoComplete="email"
                        className="glar-input"
                        placeholder="ex : babacar@gmail.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                      <p className="text-xs text-[var(--mute)]">
                        Un code de vérification à 6 chiffres sera envoyé à cette adresse pour valider votre compte.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="register-password" className="block text-sm font-semibold">
                        Mot de passe
                      </label>
                      <div className="relative">
                        <input
                          id="register-password"
                          type={showPwd ? 'text' : 'password'}
                          required
                          minLength={8}
                          maxLength={72}
                          autoComplete="new-password"
                          className="glar-input pr-11"
                          placeholder="Choisissez un mot de passe"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd((v) => !v)}
                          aria-label={showPwd ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[var(--mute)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      <p className="text-xs text-[var(--mute)]">
                        8 caractères minimum, avec au moins une lettre et un chiffre.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="register-confirm" className="block text-sm font-semibold">
                        Confirmer le mot de passe
                      </label>
                      <input
                        id="register-confirm"
                        type={showPwd ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={72}
                        autoComplete="new-password"
                        className="glar-input"
                        placeholder="Saisissez-le une seconde fois"
                        value={passwordConfirm}
                        onChange={(e) => setPasswordConfirm(e.target.value)}
                      />
                    </div>

                    <label className="flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--paper)]/70 p-3.5 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={seedStarter}
                        onChange={(e) => setSeedStarter(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[var(--brand)]"
                      />
                      <span>
                        Précharger un portail modèle L3 GLAR (vous pourrez créer vos propres portails pour toute autre filière).
                      </span>
                    </label>

                    <button type="submit" disabled={busy} className="glar-btn glar-btn-primary w-full h-12 text-base">
                      {busy ? 'Envoi du code…' : 'Recevoir mon code de vérification'}
                    </button>
                  </form>
                )}

                {tab === 'verify' && !verifiedSession && (
                  <div className="mt-4 space-y-4">
                    <div className="flex items-start gap-3 rounded-xl border border-[var(--line)] bg-[var(--paper)]/80 p-4">
                      <span className="grid place-items-center h-10 w-10 rounded-xl bg-[var(--brand-tint)] text-[var(--brand)] shrink-0">
                        <MailCheck className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-display text-lg font-bold text-[var(--ink)]">
                          Vérification de votre adresse e-mail
                        </h3>
                        <p className="text-xs sm:text-sm text-[var(--ink-soft)] mt-0.5 break-all">
                          Saisissez le code à 6 chiffres envoyé à <strong className="text-[var(--ink)]">{pendingEmail}</strong>.
                        </p>
                      </div>
                    </div>

                    {emailDelivery === 'preview' && previewCode && (
                      <div className="rounded-xl border border-dashed border-[var(--brand)] bg-[var(--brand-tint)]/70 p-3.5 text-xs sm:text-sm">
                        <span className="block font-semibold text-[var(--brand-deep)]">
                          Code de vérification (serveur SMTP non configuré en local) :
                        </span>
                        <span className="mt-1 inline-block font-mono-num text-xl font-bold tracking-[0.25em] text-[var(--ink)] select-all">
                          {previewCode}
                        </span>
                      </div>
                    )}

                    <form onSubmit={handleVerifyEmail} className="space-y-4">
                      <div className="space-y-1.5">
                        <label htmlFor="verify-otp-code" className="block text-sm font-semibold">
                          Code de vérification (6 chiffres)
                        </label>
                        <input
                          id="verify-otp-code"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]{6}"
                          maxLength={6}
                          required
                          autoComplete="one-time-code"
                          className="glar-input font-mono-num text-center text-xl sm:text-2xl tracking-[0.25em] sm:tracking-[0.4em]"
                          placeholder="000000"
                          value={verificationCode}
                          onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        />
                        <p className="text-xs text-[var(--mute)]">
                          Code valable 15 minutes (5 tentatives maximum).
                        </p>
                      </div>

                      <button type="submit" disabled={busy || verificationCode.length < 6} className="glar-btn glar-btn-primary w-full h-12 text-base">
                        {busy ? 'Vérification…' : 'Vérifier et activer mon compte'}
                      </button>
                    </form>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleResendCode}
                        className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand)] hover:text-[var(--brand-deep)] cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Renvoyer un code
                      </button>

                      <button
                        type="button"
                        onClick={() => switchAuthTab('login')}
                        className="font-semibold text-[var(--ink-soft)] underline underline-offset-4 hover:text-[var(--ink)] cursor-pointer"
                      >
                        Retour à la connexion
                      </button>
                    </div>
                  </div>
                )}

                {tab === 'forgot' && (
                  <div className="mt-2 space-y-4">
                    <div>
                      <h3 className="font-display text-xl font-bold text-[var(--ink)]">
                        Réinitialiser le mot de passe
                      </h3>
                      <p className="mt-1 text-sm text-[var(--ink-soft)]">
                        Saisissez votre nom d&apos;utilisateur (ou e-mail) et le code de récupération reçu à l&apos;activation de votre compte.
                      </p>
                    </div>

                    <form onSubmit={handleReset} className="space-y-3.5">
                      <div className="space-y-1.5">
                        <label htmlFor="forgot-username" className="block text-sm font-semibold">
                          Nom d&apos;utilisateur ou adresse e-mail
                        </label>
                        <input
                          id="forgot-username"
                          type="text"
                          required
                          autoCapitalize="none"
                          autoCorrect="off"
                          className="glar-input"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="forgot-code" className="block text-sm font-semibold">
                          Code de récupération
                        </label>
                        <input
                          id="forgot-code"
                          type="text"
                          required
                          autoCapitalize="characters"
                          autoCorrect="off"
                          autoComplete="off"
                          className="glar-input font-mono-num"
                          placeholder="XXXX-XXXX-XXXX-XXXX"
                          value={recoveryInput}
                          onChange={(e) => setRecoveryInput(e.target.value)}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="forgot-password" className="block text-sm font-semibold">
                          Nouveau mot de passe
                        </label>
                        <input
                          id="forgot-password"
                          type="password"
                          required
                          minLength={8}
                          maxLength={72}
                          autoComplete="new-password"
                          className="glar-input"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                        <p className="text-xs text-[var(--mute)]">
                          8 caractères minimum, avec au moins une lettre et un chiffre.
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="forgot-confirm" className="block text-sm font-semibold">
                          Confirmer le nouveau mot de passe
                        </label>
                        <input
                          id="forgot-confirm"
                          type="password"
                          required
                          minLength={8}
                          maxLength={72}
                          autoComplete="new-password"
                          className="glar-input"
                          value={passwordConfirm}
                          onChange={(e) => setPasswordConfirm(e.target.value)}
                        />
                      </div>

                      <button type="submit" disabled={busy} className="glar-btn glar-btn-primary w-full h-12 text-base">
                        {busy ? 'Réinitialisation…' : 'Réinitialiser le mot de passe'}
                      </button>
                    </form>

                    <p className="text-center text-sm">
                      <button
                        type="button"
                        onClick={() => switchAuthTab('login')}
                        className="font-semibold text-[var(--brand)] underline underline-offset-4 hover:text-[var(--brand-deep)] cursor-pointer"
                      >
                        Retour à la connexion
                      </button>
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Colonne latérale basse : Dédicace verrouillée & Installation PWA (masquée si déjà installée) */}
          <div className="space-y-5">
            <section
              aria-label="Dédicace"
              className={`rounded-2xl bg-[var(--brand-deep)] text-white border border-white/10 p-6 shadow-xl ${
                shaking ? 'glar-shake' : ''
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[var(--gold)] mb-3">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Dédicace privée</span>
              </div>

              {dedicationStep === 'hint' && (
                <button
                  type="button"
                  onClick={() => {
                    setDedicationStep('password');
                    setSecretError(false);
                    setTimeout(() => secretInputRef.current?.focus(), 40);
                  }}
                  className="flex items-start gap-3.5 w-full text-left cursor-pointer group"
                >
                  <span className="grid place-items-center h-10 w-10 rounded-xl bg-white/10 text-[var(--gold)] shrink-0">
                    <Lock className="h-5 w-5" />
                  </span>
                  <span>
                    <strong className="block font-display text-lg font-bold group-hover:underline">
                      Code source du cœur
                    </strong>
                    <span className="block text-sm text-[#b5d3cb] mt-0.5">
                      Touchez ici pour déverrouiller la source d&apos;inspiration
                    </span>
                  </span>
                </button>
              )}

              {dedicationStep === 'password' && (
                <form onSubmit={handleDedicationSubmit} className="space-y-3">
                  <label htmlFor="dedication-secret-input" className="block text-sm font-semibold">
                    Mot de passe secret
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      ref={secretInputRef}
                      id="dedication-secret-input"
                      type="password"
                      className="glar-input bg-white/95 min-w-0 flex-1"
                      placeholder="Mot de passe"
                      autoComplete="off"
                      value={secretInput}
                      onChange={(e) => setSecretInput(e.target.value)}
                    />
                    <button type="submit" className="glar-btn glar-btn-primary shrink-0">
                      Ouvrir
                    </button>
                  </div>
                  <div className="flex items-center justify-between min-h-[24px]">
                    {secretError ? (
                      <p role="alert" className="text-sm font-semibold text-[#ffb3a8]">
                        Mot de passe incorrect.
                      </p>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => setDedicationStep('hint')}
                      className="glar-btn glar-btn-sm text-[#c3dcd5] hover:bg-white/10 hover:text-white"
                    >
                      Annuler
                    </button>
                  </div>
                </form>
              )}

              {dedicationStep === 'unlocked' && dedicationData && (
                <div className="flex items-center gap-4">
                  <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-full border-[3px] border-[var(--gold)] bg-[#06201c]">
                    <img
                      src={dedicationData.photo || '/api/dedication/photo'}
                      alt={dedicationData.nom || 'Dédicace'}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-[center_22%]"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-[#b5d3cb]">{dedicationData.intro}</p>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold text-[var(--gold)] leading-tight">
                      {dedicationData.nom}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleLockDedication}
                    title="Verrouiller la dédicace"
                    aria-label="Verrouiller la dédicace"
                    className="p-2 rounded-lg text-[#c3dcd5] hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <Lock className="h-4 w-4" />
                  </button>
                </div>
              )}
            </section>

            {/* Carte d'installation PWA BM+ : masquée dès que l'application est installée */}
            {!pwaInstalled && (
              <div className="glar-card p-5 space-y-3.5">
                <div className="flex items-center gap-3.5">
                  <img
                    src="/pwa-192x192.png"
                    alt="Icône BM+"
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded-xl border border-[#ecc04c]/40 shadow-xs shrink-0"
                  />
                  <div>
                    <h3 className="font-display text-base font-bold text-[var(--ink)]">
                      Application BM+ installable
                    </h3>
                    <p className="text-xs text-[var(--ink-soft)] leading-relaxed">
                      Installez BM+ sur votre téléphone ou ordinateur pour accéder à vos cours même hors ligne.
                    </p>
                  </div>
                </div>
                <PWAInstallButton />
              </div>
            )}
          </div>
        </motion.div>

        <footer className="mx-auto max-w-[1060px] mt-14 pt-6 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--mute)]">
          <BmPlusLogo size="sm" tone="dark" />
          <p>
            &copy; {new Date().getFullYear()} BM+ · Espace de révision multi-filières (L1–M2) &amp; Portails sur mesure
          </p>
        </footer>
      </main>
    </div>
  );
}
