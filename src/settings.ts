// Lokale Einstellungen (nur localStorage, nichts verlässt das Gerät).
import { DEFAULT_A4, type Level, type Mode } from './notes';
import { DEFAULT_TRACKER } from './audio/tracker';
import type { Exercise } from './exercises';

export type ThemePref = 'auto' | 'light' | 'dark';

export interface Settings {
  a4: number;
  threshold: number;
  calibratedAt: string | null;
  mode: Mode;
  level: Level;
  showMeter: boolean; // Pegel-, Hz- und Notenanzeige unter der Rückmeldung (standardmäßig aus)
  theme: ThemePref;
  showNames: boolean; // Notenname unter der Note (Lernhilfe)
  view: 'read' | 'songs';
  micLatencyMs: number; // Ausgleich der Mikrofon-Verzögerung im Liedmodus
  feedbackSound: boolean; // kurzer Ton bei richtig/falsch im Notenlesen (standardmäßig aus)
  keepAwake: boolean; // Bildschirm anlassen
  fullKeyboard: boolean; // Bildschirm-Klaviatur A0–C8 statt C2–E6
  exercise: Exercise; // Übungsart im Notenlesen
  showFingers: boolean; // Fingersätze im Notenblatt
  path: string; // gewählter Lernpfad
}

const KEY = 'learn-piano.settings.v1';

export const DEFAULTS: Settings = {
  a4: DEFAULT_A4,
  threshold: DEFAULT_TRACKER.threshold,
  calibratedAt: null,
  mode: 'treble',
  level: 'five',
  showMeter: false,
  theme: 'auto',
  showNames: true,
  view: 'read',
  micLatencyMs: 60,
  feedbackSound: false,
  keepAwake: true,
  fullKeyboard: false,
  exercise: 'read',
  showFingers: true,
  path: 'lesen',
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    /* ignorieren */
  }
  return { ...DEFAULTS };
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* privat/voll: dann eben nicht */
  }
}

/** Kalibrierung zurücksetzen, Modus und Anzeige behalten. */
export function resetCalibration(s: Settings): Settings {
  return { ...s, a4: DEFAULTS.a4, threshold: DEFAULTS.threshold, calibratedAt: null };
}
