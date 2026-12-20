import { describe, expect, it } from 'vitest';
import { checkQuiet, checkA4Sample, checkC4, evaluateA4, thresholdFromNoise, MIN_THRESHOLD } from '../src/calibration';
import { midiToFreq } from '../src/notes';

describe('Kalibrierung', () => {
  it('Schwelle aus Raumruhe', () => {
    expect(thresholdFromNoise(Array(100).fill(0.002))).toBeCloseTo(0.006);
    expect(thresholdFromNoise([0])).toBe(MIN_THRESHOLD);
  });
  it('A4: Median aus drei stimmigen Messungen', () => {
    const r = evaluateA4([436.1, 436.4, 435.9]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.a4).toBeCloseTo(436.1);
  });
  it('A4: widersprüchliche Messungen werden abgelehnt', () => {
    expect(evaluateA4([440, 445, 436]).ok).toBe(false);
  });
  it('A4: falsche Oktave oder Taste wird erkannt', () => {
    expect(checkA4Sample(437).ok).toBe(true);
    const r = checkA4Sample(220);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/Oktave tiefer/);
    expect(checkA4Sample(493.9).ok).toBe(false); // H4
  });
  it('C4-Prüfung mit neuer Referenz', () => {
    const a4 = 432;
    expect(checkC4(midiToFreq(60, a4), a4)).toEqual({ ok: true, midi: 60 });
    expect(checkC4(midiToFreq(72, a4), a4)).toEqual({ ok: false, midi: 72 });
  });
  it('Ruhemessung: Ton oder Lärm wird abgelehnt', () => {
    const quiet = Array.from({ length: 100 }, () => ({ rms: 0.002, clarity: 0.3, freq: null }));
    expect(checkQuiet(quiet).ok).toBe(true);
    const tone = quiet.map((f, i) => (i < 30 ? { rms: 0.1, clarity: 0.98, freq: 440 } : f));
    expect(checkQuiet(tone).ok).toBe(false);
    expect(checkQuiet(quiet.map(() => ({ rms: 0.05, clarity: 0.2, freq: null }))).ok).toBe(false);
    expect(checkQuiet([]).ok).toBe(false);
  });
});
