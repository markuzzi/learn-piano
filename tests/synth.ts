// Einfacher Klavier-Ersatz für Tests: Teiltöne mit leichter Inharmonizität, exponentielles Abklingen, Rauschen.
import { FrameAnalyzer, type Frame } from '../src/audio/analyze';
import { midiToFreq } from '../src/notes';

export const SR = 48000;
export const WINDOW = 4096;
export const HOP = 800; // ~60 Bilder/s wie requestAnimationFrame

export interface Strike {
  midi: number;
  at: number; // s
  amp?: number;
  decay?: number; // Zeitkonstante in s
  a4?: number;
  release?: number; // s: Taste losgelassen, Dämpfer stoppt die Saite schnell
}

/** Deterministisches Rauschen */
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
}

export function render(strikes: Strike[], seconds: number, noise = 0.001): Float32Array {
  const n = Math.round(seconds * SR);
  const out = new Float32Array(n);
  const rnd = lcg(7);
  for (let i = 0; i < n; i++) out[i] = noise * rnd();
  for (const s of strikes) {
    const f0 = midiToFreq(s.midi, s.a4 ?? 440);
    const amp = s.amp ?? 0.3;
    const tau = s.decay ?? 1.2;
    const start = Math.round(s.at * SR);
    const B = 0.0004; // Inharmonizität
    const partials = [1, 0.6, 0.35, 0.25, 0.15, 0.1];
    for (let i = start; i < n; i++) {
      const t = (i - start) / SR;
      let env = amp * Math.min(1, t / 0.003) * Math.exp(-t / tau);
      if (s.release !== undefined && t > s.release - s.at) env *= Math.exp(-(t - (s.release - s.at)) / 0.06);
      if (t > 0.01 && env < 1e-5) break;
      let v = 0;
      partials.forEach((a, k) => {
        const h = k + 1;
        const fh = f0 * h * Math.sqrt(1 + B * h * h);
        if (fh < SR / 2) v += a * Math.exp((-t * h) / (tau * 3)) * Math.sin(2 * Math.PI * fh * t);
      });
      out[i] += env * v;
    }
  }
  return out;
}

export function frames(signal: Float32Array): Frame[] {
  const fa = new FrameAnalyzer(WINDOW);
  const res: Frame[] = [];
  for (let end = WINDOW; end <= signal.length; end += HOP) {
    const t = (end / SR) * 1000;
    res.push(fa.analyze(signal.subarray(end - WINDOW, end), SR, t));
  }
  return res;
}
