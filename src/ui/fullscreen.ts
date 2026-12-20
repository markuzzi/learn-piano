// Vollbild über die Fullscreen API (mit webkit-Präfix für ältere Silk/Chromium-Versionen).
type FsDoc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

const doc = document as FsDoc;
const root = document.documentElement as FsEl;

export const fullscreenSupported = () =>
  !!(root.requestFullscreen || root.webkitRequestFullscreen) && (document.fullscreenEnabled ?? true);

export const isFullscreen = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);

export async function toggleFullscreen() {
  try {
    if (isFullscreen()) await (doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.());
    else await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen?.());
  } catch {
    /* vom Browser abgelehnt: ignorieren */
  }
}

export function onFullscreenChange(fn: () => void) {
  document.addEventListener('fullscreenchange', fn);
  document.addEventListener('webkitfullscreenchange', fn);
}
