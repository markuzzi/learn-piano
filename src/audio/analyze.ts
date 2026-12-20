// Analyse eines Messfensters: Pegel (RMS) und Tonhöhe (McLeod Pitch Method via Pitchy).
// Rein rechnerisch, ohne Browser-APIs – dadurch auch in Node testbar.
import { PitchDetector } from 'pitchy';

export interface Frame {
  t: number; // Zeit in ms
  rms: number; // Pegel 0..1
  freq: number | null; // erkannte Grundfrequenz in Hz oder null
  clarity: number; // 0..1, Pitchy-Klarheit
}

export const MIN_FREQ = 25; // unter A0 (27,5 Hz)
export const MAX_FREQ = 4500; // über C8 (4186 Hz)

export function rms(buf: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

export class FrameAnalyzer {
  private detector: PitchDetector<Float32Array>;

  constructor(readonly size: number) {
    this.detector = PitchDetector.forFloat32Array(size);
    this.detector.minVolumeDecibels = -60;
  }

  analyze(buf: Float32Array, sampleRate: number, t: number): Frame {
    const level = rms(buf);
    const [pitch, clarity] = this.detector.findPitch(buf, sampleRate);
    const ok = Number.isFinite(pitch) && pitch >= MIN_FREQ && pitch <= MAX_FREQ && clarity > 0;
    return { t, rms: level, freq: ok ? pitch : null, clarity: ok ? clarity : 0 };
  }
}
