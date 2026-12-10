import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const INSTALLED_STORAGE_KEY = 'bm_plus_pwa_installed';

function readStoredInstalled(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(INSTALLED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStoredInstalled(installed: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    if (installed) {
      window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(INSTALLED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

function checkStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(() => checkStandaloneDisplay() || readStoredInstalled());
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const standalone = checkStandaloneDisplay();
    if (standalone) {
      writeStoredInstalled(true);
      setIsInstalled(true);
    } else if (readStoredInstalled()) {
      setIsInstalled(true);
    }

    const nav = window.navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<Array<{ platform?: string; url?: string }>>;
    };
    if (typeof nav.getInstalledRelatedApps === 'function') {
      nav
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            writeStoredInstalled(true);
            setIsInstalled(true);
          }
        })
        .catch(() => {
          // Ignore unsupported browser errors
        });
    }

    const ua = window.navigator.userAgent || '';
    const ios =
      (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) &&
      !(window as Window & { MSStream?: unknown }).MSStream;
    setIsIOS(ios);

    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = () => {
      if (checkStandaloneDisplay()) {
        writeStoredInstalled(true);
        setIsInstalled(true);
      }
    };
    standaloneQuery.addEventListener?.('change', onDisplayModeChange);

    // If Chrome/Edge fires beforeinstallprompt in a browser tab, the app is not currently installed
    const onPrompt = (e: Event) => {
      e.preventDefault();
      if (!checkStandaloneDisplay()) {
        writeStoredInstalled(false);
        setIsInstalled(false);
      }
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      writeStoredInstalled(true);
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      standaloneQuery.removeEventListener?.('change', onDisplayModeChange);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = async (): Promise<'prompted' | 'ios' | 'unavailable'> => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const res = await deferredPrompt.userChoice;
      if (res.outcome === 'accepted') {
        writeStoredInstalled(true);
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
      return 'prompted';
    }
    if (isIOS) return 'ios';
    return 'unavailable';
  };

  return {
    canPromptNative: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    promptInstall,
  };
}
