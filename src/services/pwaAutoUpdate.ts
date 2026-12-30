import { registerSW } from 'virtual:pwa-register';

const UPDATE_CHECK_INTERVAL_MS = 60 * 1000;
const RELOAD_COOLDOWN_MS = 10 * 1000;
const RELOAD_GUARD_KEY = 'pnap_pwa_last_auto_reload_at';

let initialized = false;
let reloadScheduled = false;
let pendingSilentReload = false;

function canReloadNow(): boolean {
  try {
    const raw = window.sessionStorage.getItem(RELOAD_GUARD_KEY);
    const last = raw ? Number(raw) : 0;
    if (Number.isFinite(last) && Date.now() - last < RELOAD_COOLDOWN_MS) {
      return false;
    }
  } catch {
    // ignore storage errors
  }
  return true;
}

function markReloadTimestamp(): void {
  try {
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

function isUserTypingInField(): boolean {
  const el = document.activeElement;
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return el.isContentEditable;
}

function performSilentReload(): void {
  if (reloadScheduled || !canReloadNow()) return;
  reloadScheduled = true;
  pendingSilentReload = false;
  markReloadTimestamp();
  window.location.reload();
}

function scheduleSilentReload(): void {
  if (reloadScheduled || !canReloadNow()) return;
  if (document.visibilityState === 'hidden' || !isUserTypingInField()) {
    performSilentReload();
    return;
  }
  pendingSilentReload = true;
}

export function initPwaAutoUpdate(): void {
  if (initialized || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  initialized = true;

  if (import.meta.env?.DEV) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        registrations.forEach((registration) => {
          void registration.unregister();
        });
      })
      .catch(() => {
        // ignora erros ao limpar SW de desenvolvimento
      });
    return;
  }

  // Apenas recarrega automaticamente se já existia um controller ativo antes (evita reload no 1.º acesso)
  const hadInitialController = Boolean(navigator.serviceWorker.controller);

  let activeRegistration: ServiceWorkerRegistration | undefined;

  const checkForUpdate = () => {
    if (!activeRegistration || navigator.onLine === false) return;
    void activeRegistration.update().catch(() => {
      // ignora falhas transitórias de rede
    });
  };

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      activeRegistration = registration;
      if (!registration) return;

      // Verifica imediatamente e depois a cada 60s enquanto online
      checkForUpdate();
      window.setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);

      // Verifica imediatamente ao regressar ao separador / foco / rede
      window.addEventListener('focus', checkForUpdate);
      window.addEventListener('online', checkForUpdate);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkForUpdate();
        } else if (pendingSilentReload) {
          performSilentReload();
        }
      });
    },
    onNeedRefresh() {
      // Caso o navegador ainda sinalize waiting, ativa silenciosamente
      if (activeRegistration?.waiting) {
        activeRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      if (hadInitialController) {
        scheduleSilentReload();
      }
    }
  });

  // Quando o novo Service Worker assume o controlo, atualiza silenciosamente sem intervenção
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadInitialController) return;
    scheduleSilentReload();
  });

  // Se o utilizador estava a preencher um formulário, conclui o reload ao sair do campo
  document.addEventListener('focusout', () => {
    if (!pendingSilentReload) return;
    window.setTimeout(() => {
      if (pendingSilentReload && !isUserTypingInField()) {
        performSilentReload();
      }
    }, 150);
  });

  // Auto-recuperação silenciosa se um chunk lazy antigo já não existir após novo deploy
  window.addEventListener('vite:preloadError', (event) => {
    if (canReloadNow()) {
      event.preventDefault();
      performSilentReload();
    }
  });
}
