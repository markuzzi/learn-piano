import { describe, expect, it } from 'vitest';
import { fingerFor, freqToNote, germanName, judge, midiToFreq, nextTask, notesFor, vexKey, isWhite, type Level } from '../src/notes';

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
  it('Stufe Fünf-Finger-Lage in C: RH C4–G4, LH C3–G3', () => {
    expect(notesFor('treble', 'five').map(germanName)).toEqual(['C4', 'D4', 'E4', 'F4', 'G4']);
    expect(notesFor('bass', 'five').map(germanName)).toEqual(['C3', 'D3', 'E3', 'F3', 'G3']);
  });
  it('Stufe Oktave: C4–C5 und C3–C4', () => {
    expect(notesFor('treble', 'octave').map(germanName)).toEqual(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'H4', 'C5']);
    expect(notesFor('bass', 'octave').map(germanName)).toEqual(['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'H3', 'C4']);
  });
  it('Stufe Klangraum 2: RH C4–F5, LH G2–C4; nur weiße Tasten', () => {
    expect(notesFor('treble', 'wide').map(germanName)).toEqual(
      ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'H4', 'C5', 'D5', 'E5', 'F5'],
    );
    expect(notesFor('bass', 'wide').map(germanName)).toEqual(
      ['G2', 'A2', 'H2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'H3', 'C4'],
    );
    for (const l of ['five', 'octave', 'wide'] as Level[]) {
      expect(notesFor('bass', l).every(isWhite)).toBe(true);
      expect(notesFor('treble', l).every(isWhite)).toBe(true);
    }
  });
  it('Fingersatz wie im Lehrbuch', () => {
    expect(['C4', 'D4', 'E4', 'F4', 'G4'].map((_, i) => fingerFor('treble', notesFor('treble', 'five')[i]))).toEqual([
      'RH 1', 'RH 2', 'RH 3', 'RH 4', 'RH 5',
    ]);
    expect(notesFor('bass', 'five').map((m) => fingerFor('bass', m))).toEqual(['LH 5', 'LH 4', 'LH 3', 'LH 2', 'LH 1']);
    expect(fingerFor('treble', 69)).toBeNull();
  });
  it('nextTask bleibt in Stufe und Schlüssel, wiederholt nicht direkt, mischt im Modus gemischt', () => {
    for (const level of ['five', 'octave', 'wide'] as Level[]) {
      let t = nextTask('mixed', level);
      const clefs = new Set<string>();
      for (let i = 0; i < 200; i++) {
        const n = nextTask('mixed', level, t);
        expect(n.midi).not.toBe(t.midi);
        expect(notesFor(n.clef, level)).toContain(n.midi);
        clefs.add(n.clef);
        t = n;
      }
      expect(clefs).toEqual(new Set(['treble', 'bass']));
    }
    expect(notesFor('treble', 'five')).toContain(nextTask('treble', 'five').midi);
  });
});
