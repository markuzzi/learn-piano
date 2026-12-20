// Hell/Dunkel: Einstellung 'auto' folgt dem System (prefers-color-scheme), sonst fest.
import type { ThemePref } from '../settings';

const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export const effectiveTheme = (pref: ThemePref): 'light' | 'dark' =>
  pref === 'auto' ? (mq?.matches ? 'dark' : 'light') : pref;

export function applyTheme(pref: ThemePref) {
  const t = effectiveTheme(pref);
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0b1017' : '#1f2a37');
  const btn = document.getElementById('themeBtn');
  if (btn) btn.textContent = t === 'dark' ? '☀' : '☾';
}

/** Bei Systemwechsel neu anwenden (nur relevant für 'auto'). */
export function onSystemThemeChange(fn: () => void) {
  if (!mq) return;
  if (mq.addEventListener) mq.addEventListener('change', fn);
  else (mq as MediaQueryList).addListener(fn); // ältere Chromium-Versionen
}
