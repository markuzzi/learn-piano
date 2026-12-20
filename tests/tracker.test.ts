import { describe, expect, it } from 'vitest';
import { OnsetTracker, type TrackerEvent } from '../src/audio/tracker';
import { freqToNote } from '../src/notes';
import { frames, render, SR, type Strike } from './synth';

function run(strikes: Strike[], seconds: number, noise?: number) {
  const tr = new OnsetTracker({ threshold: 0.01 });
  const ev: TrackerEvent[] = [];
  for (const f of frames(render(strikes, seconds, noise))) ev.push(...tr.push(f));
  return ev;
}
const results = (ev: TrackerEvent[]) =>
  ev.filter((e) => e.type !== 'onset').map((e) => (e.type === 'note' ? freqToNote(e.freq).midi : 'unclear'));

describe('Anschlag und Tonhöhe (synthetischer Klavierton)', () => {
  it('richtige Taste: C4 wird als 60 erkannt', () => {
    expect(results(run([{ midi: 60, at: 0.2 }], 1.5))).toEqual([60]);
  });

  it('dieselbe Note eine Oktave höher: C5 = 72, nicht 60', () => {
    expect(results(run([{ midi: 72, at: 0.2 }], 1.5))).toEqual([72]);
  });

  it('anderer Ton: D4', () => {
    expect(results(run([{ midi: 62, at: 0.2 }], 1.5))).toEqual([62]);
  });

  it('Stille und Raumrauschen: kein Ereignis', () => {
    expect(run([], 2, 0.003)).toEqual([]);
  });

  it('ausklingender Ton erzeugt kein zweites Ergebnis', () => {
    const ev = run([{ midi: 67, at: 0.2, decay: 3 }], 4);
    expect(results(ev)).toEqual([67]);
    expect(ev.filter((e) => e.type === 'onset')).toHaveLength(1);
  });

  it('dieselbe Taste zweimal neu angeschlagen: zwei Ergebnisse', () => {
    const ev = run(
      [
        { midi: 64, at: 0.2, decay: 1.5 },
        { midi: 64, at: 1.4, decay: 1.5 },
      ],
      3,
    );
    expect(results(ev)).toEqual([64, 64]);
  });

  it('neue Taste kurz nach dem Loslassen der alten (ohne Pedal)', () => {
    expect(
      results(
        run(
          [
            { midi: 60, at: 0.2, decay: 2, release: 1.1 },
            { midi: 67, at: 1.15, decay: 2 },
          ],
          2.5,
        ),
      ),
    ).toEqual([60, 67]);
  });

  it('neue Taste, während die alte leise nachklingt', () => {
    expect(
      results(
        run(
          [
            { midi: 60, at: 0.2, decay: 0.6 },
            { midi: 64, at: 1.4, decay: 2 },
          ],
          2.5,
        ),
      ),
    ).toEqual([60, 64]);
  });

  it('tiefer Bass E2 und hohes A5', () => {
    expect(results(run([{ midi: 40, at: 0.2 }], 1.5))).toEqual([40]);
    expect(results(run([{ midi: 81, at: 0.2 }], 1.5))).toEqual([81]);
  });

  it('alle Übungstöne werden mit der richtigen Oktave erkannt', () => {
    const wrong: number[] = [];
    for (let m = 40; m <= 81; m++) {
      const r = results(run([{ midi: m, at: 0.2 }], 1.2));
      if (r.length !== 1 || r[0] !== m) wrong.push(m);
    }
    expect(wrong).toEqual([]);
  });

  it('zu leiser Anschlag unter der Schwelle wird ignoriert', () => {
    expect(run([{ midi: 60, at: 0.2, amp: 0.005 }], 1.5)).toEqual([]);
  });

  it('Geräusch (Klopfen/Klatschen) zählt als unklar, nicht als falsche Note', () => {
    const sig = render([], 1.5, 0.001);
    let x = 12345;
    for (let i = Math.round(0.3 * SR); i < Math.round(0.45 * SR); i++) {
      x = (x * 1103515245 + 12345) & 0x7fffffff;
      sig[i] += 0.3 * ((x / 0x7fffffff) * 2 - 1) * Math.exp(-(i / SR - 0.3) / 0.05);
    }
    const tr = new OnsetTracker({ threshold: 0.01 });
    const ev = frames(sig).flatMap((f) => tr.push(f));
    expect(results(ev)).toEqual(['unclear']);
  });

  it('gesprochener Notenname (gleitende Stimme mit Vibrato) wird nicht als Ton gewertet', () => {
    // Stimme: Grundton gleitet in 0,4 s von 180 auf 140 Hz, 5 Hz Vibrato, mehrere Formant-Teiltöne
    const sig = render([], 1.5, 0.001);
    let ph = 0;
    for (let i = Math.round(0.3 * SR); i < Math.round(0.7 * SR); i++) {
      const t = i / SR - 0.3;
      const f = 180 - 100 * t + 4 * Math.sin(2 * Math.PI * 5 * t);
      ph += (2 * Math.PI * f) / SR;
      const env = 0.2 * Math.min(1, t / 0.02) * Math.min(1, (0.4 - t) / 0.05);
      sig[i] += env * (Math.sin(ph) + 0.8 * Math.sin(2 * ph) + 0.5 * Math.sin(3 * ph) + 0.3 * Math.sin(4 * ph));
    }
    const tr = new OnsetTracker({ threshold: 0.01 });
    const ev = frames(sig).flatMap((f) => tr.push(f));
    expect(results(ev).filter((r) => r !== 'unclear')).toEqual([]);
  });
});
