import { describe, expect, it } from 'vitest';
import { bestDay, emptyStats, recordAttempt, recordKey, dayKey, type Stats } from '../src/stats';
import type { Verdict } from '../src/notes';

const K = recordKey('five', 'treble', true);
const D = '2026-12-20';
function play(seq: [Verdict, boolean][], s: Stats = emptyStats(), day = D) {
  const recs: boolean[] = [];
  for (const [v, first] of seq) {
    const r = recordAttempt(s, K, v, first, day);
    s = r.stats;
    recs.push(r.newRecord);
  }
  return { s, recs };
}

describe('Spielstand', () => {
  it('Serie zählt richtige beim ersten Versuch, Fehler setzt zurück, unklar zählt nicht', () => {
    const { s } = play([
      ['correct', true],
      ['correct', true],
      ['unclear', true],
      ['correct', true],
    ]);
    expect(s.streak).toBe(3);
    expect(s.best[K]).toBe(3);
    const { s: s2 } = play([['wrong-octave', true]], s);
    expect(s2.streak).toBe(0);
    expect(s2.best[K]).toBe(3); // Rekord bleibt
  });

  it('richtig nach Fehlversuch zählt für den Tag, aber nicht für die Serie', () => {
    const { s } = play([
      ['wrong-note', true],
      ['correct', false],
    ]);
    expect(s.streak).toBe(0);
    expect(s.days[D]).toBe(1);
    expect(s.total).toBe(1);
  });

  it('Rekord wird je Kombination geführt', () => {
    const a = recordAttempt(emptyStats(), recordKey('five', 'treble', true), 'correct', true, D).stats;
    expect(a.best[recordKey('five', 'treble', false)]).toBeUndefined();
    expect(recordKey('octave', 'bass', false)).toBe('octave/bass/ohne');
  });

  it('neuer Rekord wird einmal gemeldet, erst ab nennenswerter Serie', () => {
    const seq: [Verdict, boolean][] = Array(6).fill(['correct', true]);
    // erster Lauf: Rekord von 0 → gefeiert wird nur bei Serie 5
    const { s, recs } = play(seq);
    expect(recs).toEqual([false, false, false, false, true, false]);
    // zweiter Lauf: alter Rekord 6 → Meldung genau beim 7. Treffer
    const s0 = { ...s, streak: 0 };
    const { recs: r2 } = play(Array(8).fill(['correct', true]), s0);
    expect(r2.indexOf(true)).toBe(6);
    expect(r2.filter(Boolean)).toHaveLength(1);
  });

  it('Tageszähler und bester Tag', () => {
    let { s } = play(Array(4).fill(['correct', true]), emptyStats(), '2026-12-19');
    s = { ...s, streak: 0 };
    ({ s } = play(Array(2).fill(['correct', true]), s, '2026-12-20'));
    expect(s.days).toEqual({ '2026-12-19': 4, '2026-12-20': 2 });
    expect(bestDay(s)).toBe(4);
    expect(s.total).toBe(6);
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
