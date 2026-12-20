import { describe, expect, it } from 'vitest';
import { buildMeasures, meterOf, splitDuration } from '../src/notation';
import { CLASSICS, SONGS, parseMelody, twoHandSong } from '../src/songs';

const fmt = (items: { midi: number | null; dur: string; dots: number; tieNext: boolean }[]) =>
  items.map((i) => `${i.midi ?? 'P'}:${i.dur}${'.'.repeat(i.dots)}${i.tieNext ? '~' : ''}`).join(' ');

describe('Notenblatt', () => {
  it('Taktangaben', () => {
    expect(meterOf({ beatsPerBar: 4 })).toEqual({ num: 4, den: 4, beatQ: 1 });
    expect(meterOf({ beatsPerBar: 3, meter: '3/8' }).beatQ).toBe(0.5);
    expect(meterOf({ beatsPerBar: 8, meter: '4/4' }).beatQ).toBe(0.5);
  });

  it('Notenwerte zerlegen', () => {
    expect(splitDuration(3).map((p) => p.dur + '.'.repeat(p.dots))).toEqual(['h.']);
    expect(splitDuration(2.5).map((p) => p.dur)).toEqual(['h', '8']);
    expect(splitDuration(0.75).map((p) => p.dur + '.'.repeat(p.dots))).toEqual(['8.']);
  });

  it('Takte mit Pausen und Haltebogen über den Taktstrich', () => {
    const ms = buildMeasures(parseMelody('P:1 C4:2 D4:2 | E4:3'), { beatsPerBar: 4 });
    expect(ms).toHaveLength(2);
    expect(fmt(ms[0].hands.right)).toBe('P:q 60:h 62:q~');
    expect(fmt(ms[1].hands.right)).toBe('62:q 64:h.');
    expect(fmt(ms[0].hands.left)).toBe('P:w');
  });

  it('3/8: Schlag = Achtel', () => {
    const s = twoHandSong('t', 'T', 'wide', 90, 3, 'E5:0.5 Dis5:0.5 E5:2', 'A2:3');
    const ms = buildMeasures(s.notes, { beatsPerBar: 3, meter: '3/8' });
    expect(fmt(ms[0].hands.right)).toBe('76:16 75:16 76:q');
    expect(fmt(ms[0].hands.left)).toBe('45:q.');
  });

  it('alle Lieder füllen jeden Takt genau', () => {
    for (const s of [...SONGS, ...CLASSICS]) {
      const m = meterOf(s);
      const barQ = s.beatsPerBar * m.beatQ;
      for (const ms of buildMeasures(s.notes, s)) {
        for (const h of ['right', 'left'] as const) {
          const sum = ms.hands[h].reduce((a, i) => a + ({ w: 4, h: 2, q: 1, '8': 0.5, '16': 0.25, '32': 0.125 }[i.dur]! * (i.dots ? 1.5 : 1)), 0);
          expect(sum, `${s.title} Takt ${ms.startBeat / s.beatsPerBar + 1} ${h}`).toBeCloseTo(barQ);
        }
      }
    }
  });
});
