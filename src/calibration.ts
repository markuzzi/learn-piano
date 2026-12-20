// Kalibrierlogik (rein rechnerisch): Pegelschwelle aus Raumruhe, A4-Referenz aus drei Anschlägen.
import { DEFAULT_A4, centsBetween, freqToNote, median } from './notes';

export const MIN_THRESHOLD = 0.004;
export const MAX_THRESHOLD = 0.1;

/** Pegelschwelle: 95. Perzentil der Raumruhe × 3 (≈ +10 dB), begrenzt. */
export function thresholdFromNoise(rmsSamples: number[]): number {
  if (!rmsSamples.length) return MIN_THRESHOLD;
  const s = [...rmsSamples].sort((a, b) => a - b);
  const p95 = s[Math.min(s.length - 1, Math.floor(s.length * 0.95))];
  return Math.min(MAX_THRESHOLD, Math.max(MIN_THRESHOLD, p95 * 3));
}

/** War es während der Ruhemessung wirklich ruhig? Ein klarer Ton in >15 % der Fenster oder sehr lauter Raum = nein. */
export function checkQuiet(frames: { rms: number; clarity: number; freq: number | null }[]): { ok: true } | { ok: false; reason: string } {
  if (!frames.length) return { ok: false, reason: 'Keine Messwerte vom Mikrofon.' };
  const tonal = frames.filter((f) => f.freq !== null && f.clarity >= 0.9 && f.rms >= 0.01).length;
  if (tonal / frames.length > 0.15) return { ok: false, reason: 'Während der Ruhemessung war ein Ton zu hören. Bitte wiederholen.' };
  if (thresholdFromNoise(frames.map((f) => f.rms)) >= MAX_THRESHOLD)
    return { ok: false, reason: 'Der Raum ist zu laut für eine sichere Erkennung. Bitte für Ruhe sorgen und wiederholen.' };
  return { ok: true };
}

/** Eine A4-Messung muss innerhalb eines Halbtons um 440 Hz liegen (sonst falsche Taste/Oktave). */
export const A4_WINDOW_CENTS = 100;
/** Maximale Spreizung der drei Messungen. */
export const A4_MAX_SPREAD_CENTS = 15;
export const A4_SAMPLES = 3;

export function checkA4Sample(freq: number): { ok: true } | { ok: false; reason: string } {
  const c = centsBetween(DEFAULT_A4, freq);
  if (Math.abs(c) <= A4_WINDOW_CENTS) return { ok: true };
  const oct = Math.round(c / 1200);
  if (oct !== 0 && Math.abs(c - oct * 1200) <= A4_WINDOW_CENTS)
    return { ok: false, reason: `Das klang eine Oktave ${oct > 0 ? 'höher' : 'tiefer'} (${freq.toFixed(1)} Hz). Bitte das A über dem mittleren C spielen.` };
  return { ok: false, reason: `Das war kein A4 (${freq.toFixed(1)} Hz erkannt).` };
}

export type A4Result = { ok: true; a4: number; spreadCents: number } | { ok: false; reason: string; spreadCents: number };

export function evaluateA4(freqs: number[]): A4Result {
  const spread = centsBetween(Math.min(...freqs), Math.max(...freqs));
  if (freqs.length < A4_SAMPLES) return { ok: false, reason: 'Zu wenige Messungen.', spreadCents: spread };
  if (spread > A4_MAX_SPREAD_CENTS)
    return {
      ok: false,
      reason: `Die Messungen widersprechen sich (${spread.toFixed(0)} Cent auseinander). Bitte wiederholen.`,
      spreadCents: spread,
    };
  return { ok: true, a4: median(freqs), spreadCents: spread };
}

/** Oktavprüfung mit C4 unter der neuen Referenz. */
export function checkC4(freq: number, a4: number): { ok: boolean; midi: number } {
  const { midi } = freqToNote(freq, a4);
  return { ok: midi === 60, midi };
}
