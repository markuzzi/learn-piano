// Bildschirm anlassen (Screen Wake Lock API), solange die Seite sichtbar ist. Ältere Browser kennen das nicht.
interface Sentinel {
  release(): Promise<void>;
}
type WakeNav = Navigator & { wakeLock?: { request(type: 'screen'): Promise<Sentinel> } };

let wanted = false;
let lock: Sentinel | null = null;

export const wakeLockSupported = () => !!(navigator as WakeNav).wakeLock;

async function acquire() {
  const wl = (navigator as WakeNav).wakeLock;
  if (!wanted || !wl || lock || document.visibilityState !== 'visible') return;
  try {
    lock = await wl.request('screen');
  } catch {
    lock = null; // z. B. Energiesparmodus – beim nächsten Tippen erneut versuchen
  }
}

export function setKeepAwake(on: boolean) {
  wanted = on;
  if (on) void acquire();
  else if (lock) {
    void lock.release();
    lock = null;
  }
}

// Die Sperre endet, wenn die Seite in den Hintergrund geht → beim Zurückkehren und beim Tippen neu holen
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') lock = null;
  else void acquire();
});
document.addEventListener('pointerdown', () => void acquire());
