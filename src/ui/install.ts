// „Als App installieren“ (PWA): Service Worker für den Offline-Betrieb und Installations-Knopf.

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

export function initInstall(btn: HTMLButtonElement, note: HTMLElement) {
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        /* ohne Service Worker läuft die App normal weiter, nur nicht offline */
      });
    });
  }
  const standalone = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
  let ev: InstallEvent | null = null;
  btn.hidden = true;
  note.textContent = standalone
    ? 'Die App ist installiert und läuft auch ohne Internet.'
    : 'Im Browser-Menü „Zum Startbildschirm hinzufügen“ bzw. „App installieren“ wählen. Danach startet sie im Vollbild und läuft auch ohne Internet.';
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ev = e as InstallEvent;
    btn.hidden = false;
  });
  btn.onclick = async () => {
    if (!ev) return;
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    ev = null;
    btn.hidden = true;
    if (outcome === 'accepted') note.textContent = 'Installiert – die App liegt jetzt auf dem Startbildschirm.';
  };
  window.addEventListener('appinstalled', () => {
    btn.hidden = true;
    note.textContent = 'Installiert – die App liegt jetzt auf dem Startbildschirm.';
  });
}
