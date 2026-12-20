// Bildschirm anlassen (Screen Wake Lock API) – aber nur, solange wirklich geübt wird:
// Die Sperre gilt, solange in den letzten Minuten ein Ton am Mikrofon ankam, getippt wurde oder ein Lied lief.
// Danach wird sie freigegeben und der Bildschirm darf wie gewohnt ausgehen (ein vergessenes Tablet läuft nicht leer).
// Ältere Browser kennen die API nicht.
interface Sentinel {
  release(): Promise<void>;
}
type WakeNav = Navigator & { wakeLock?: { request(type: 'screen'): Promise<Sentinel> } };

/** So lange nach der letzten Aktivität bleibt der Bildschirm noch an. */
export const IDLE_MS = 2 * 60 * 1000;

/** Soll die Sperre gehalten werden? (rein rechnerisch, testbar) */
export const shouldHold = (enabled: boolean, lastActivity: number, now: number, idleMs = IDLE_MS) =>
  enabled && lastActivity > 0 && now - lastActivity < idleMs;

let wanted = false;
let lock: Sentinel | null = null;
let pending = false;
let last = 0;

export const wakeLockSupported = () => typeof navigator !== 'undefined' && !!(navigator as WakeNav).wakeLock;

async function acquire() {
  const wl = (navigator as WakeNav).wakeLock;
  if (!wl || lock || pending || document.visibilityState !== 'visible') return;
  if (!shouldHold(wanted, last, Date.now())) return;
  pending = true;
  try {
    lock = await wl.request('screen');
  } catch {
    lock = null; // z. B. Energiesparmodus – bei der nächsten Aktivität erneut versuchen
  }
  pending = false;
}

function release() {
  if (!lock) return;
  void lock.release().catch(() => undefined);
  lock = null;
}

/** Aktivität melden: Ton am Mikrofon, Tippen, laufendes Lied. Billig, darf in jedem Bild aufgerufen werden. */
export function noteActivity() {
  last = Date.now();
  if (wanted && !lock && !pending) void acquire();
}

export function setKeepAwake(on: boolean) {
  wanted = on;
  if (on) noteActivity();
  else release();
}

if (typeof document !== 'undefined') {
  // Ohne Aktivität die Sperre wieder freigeben
  setInterval(() => {
    if (lock && !shouldHold(wanted, last, Date.now())) release();
  }, 10000);

  // Die Sperre endet, wenn die Seite in den Hintergrund geht → beim Zurückkehren neu holen
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') lock = null;
    else noteActivity();
  });
  document.addEventListener('pointerdown', noteActivity);
  document.addEventListener('keydown', noteActivity);
}
