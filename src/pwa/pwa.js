// PWA helpers: service-worker registration + "Install app" state.
// Imported once in main.jsx BEFORE React renders, so the browser's
// install offer (beforeinstallprompt) is never missed.

let deferredPrompt = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn(getInstallState()));

const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);

const isIos = () =>
  typeof navigator !== 'undefined' &&
  (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/**
 * canPrompt   the browser can show its own install dialog (Chrome, Edge, Android)
 * iosManual   iPhone/iPad: install is manual (Share -> Add to Home Screen)
 * installed   already running as an installed app
 */
export function getInstallState() {
  const installed = isStandalone();
  return { canPrompt: Boolean(deferredPrompt) && !installed, iosManual: isIos() && !installed, installed };
}

export function subscribeInstall(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function promptInstall() {
  if (!deferredPrompt) return 'unavailable';
  const evt = deferredPrompt;
  deferredPrompt = null;
  await evt.prompt();
  const { outcome } = await evt.userChoice;
  notify();
  return outcome; // 'accepted' | 'dismissed'
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // keep the event so OUR button can show the dialog
    deferredPrompt = e;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

/** Registers /sw.js in production builds only (keeps `npm run dev` free of caching surprises). */
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('Service worker not registered:', err));
  });
}
