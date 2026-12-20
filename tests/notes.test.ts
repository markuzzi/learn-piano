import { describe, expect, it } from 'vitest';
import { freqToNote, germanName, judge, midiToFreq, nextTask, notesFor, vexKey, isWhite } from '../src/notes';

describe('Frequenz → Note', () => {
  it('A4 = 440 Hz, mittleres C = C4 = MIDI 60', () => {
    expect(freqToNote(440)).toEqual({ midi: 69, cents: 0 });
    expect(freqToNote(261.63).midi).toBe(60);
    expect(germanName(60)).toBe('C4');
  });

  it('unterscheidet C4 und C5 (und C3)', () => {
    expect(freqToNote(261.63).midi).toBe(60);
    expect(freqToNote(523.25).midi).toBe(72);
    expect(freqToNote(130.81).midi).toBe(48);
    expect(germanName(72)).toBe('C5');
    expect(germanName(48)).toBe('C3');
  });

  it('verschobene Referenz: Klavier 30 Cent zu tief (A4 = 432,4 Hz)', () => {
    const a4 = 440 * Math.pow(2, -30 / 1200);
    // C4 dieses Klaviers klingt bei ~257,2 Hz
    const c4 = midiToFreq(60, a4);
    expect(freqToNote(c4, a4)).toEqual({ midi: 60, cents: 0 });
    // mit Standard-440 wäre es 30 Cent zu tief, aber noch C4
    expect(freqToNote(c4).cents).toBe(-30);
    expect(freqToNote(c4).midi).toBe(60);
  });

  it('verschobene Referenz entscheidet bei grenzwertigen Tönen', () => {
    const a4 = 440 * Math.pow(2, -45 / 1200); // 45 Cent zu tief gestimmt
    const h3 = midiToFreq(59, a4) * Math.pow(2, 10 / 1200); // H3 leicht hoch gespielt
    expect(freqToNote(h3).midi).toBe(59); // mit 440 noch H3 ...
    const cTooLow = midiToFreq(60, a4) * Math.pow(2, -10 / 1200); // C4 dieses Klaviers, etwas tief
    expect(freqToNote(cTooLow).midi).toBe(59); // ... mit 440 fälschlich H3
    expect(freqToNote(cTooLow, a4).midi).toBe(60); // mit Referenz richtig C4
  });

  it('A4 = 442 Hz', () => {
    expect(freqToNote(442, 442)).toEqual({ midi: 69, cents: 0 });
    expect(freqToNote(midiToFreq(72, 442), 442).midi).toBe(72);
  });
});

describe('Deutsche Notennamen', () => {
  it('H statt B, B = erniedrigtes H', () => {
    expect(germanName(71)).toBe('H4');
    expect(germanName(59)).toBe('H3');
    expect(germanName(70)).toBe('Ais4/B4');
  });
  it('alle weißen Tasten einer Oktave', () => {
    expect([60, 62, 64, 65, 67, 69, 71].map(germanName)).toEqual(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'H4']);
  });
  it('Kreuztöne', () => {
    expect([61, 63, 66, 68].map(germanName)).toEqual(['Cis4', 'Dis4', 'Fis4', 'Gis4']);
  });
  it('Oktavgrenze liegt zwischen H und C', () => {
    expect(germanName(47)).toBe('H2');
    expect(germanName(48)).toBe('C3');
  });
  it('VexFlow-Schlüssel', () => {
    expect(vexKey(60)).toBe('c/4');
    expect(vexKey(71)).toBe('b/4');
  });
});

describe('Bewertung und Aufgaben', () => {
  it('judge', () => {
    expect(judge(60, 60)).toBe('correct');
    expect(judge(60, 72)).toBe('wrong-octave');
    expect(judge(60, 62)).toBe('wrong-note');
    expect(judge(60, null)).toBe('unclear');
  });
  it('Übungsbereiche nur weiße Tasten in der Mittellage', () => {
    expect(notesFor('treble').map(germanName)[0]).toBe('C4');
    expect(notesFor('treble').at(-1)).toBe(81);
    expect(notesFor('bass').map(germanName)[0]).toBe('E2');
    expect(notesFor('bass').every(isWhite)).toBe(true);
  });
  it('nextTask wiederholt nicht direkt und wechselt im Modus gemischt', () => {
    let t = nextTask('mixed');
    const clefs = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const n = nextTask('mixed', t);
      expect(n.midi).not.toBe(t.midi);
      expect(notesFor(n.clef)).toContain(n.midi);
      clefs.add(n.clef);
      t = n;
    }
    expect(clefs).toEqual(new Set(['treble', 'bass']));
  });
});
