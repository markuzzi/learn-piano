import { describe, expect, it } from 'vitest';
import { LEVELS, germanName } from '../src/notes';
import { SONGS, SongSession, notesForHand, parseMelody, parseNoteName } from '../src/songs';

describe('Lieder', () => {
  it('Notennamen deutsch', () => {
    expect(parseNoteName('C4')).toBe(60);
    expect(parseNoteName('H3')).toBe(59);
    expect(parseNoteName('B3')).toBe(58);
    expect(parseNoteName('Fis4')).toBe(66);
    expect(parseNoteName('Es4')).toBe(63);
    expect(() => parseNoteName('X4')).toThrow();
  });

  it('Melodie mit Dauern, Taktstrichen und Pausen', () => {
    expect(parseMelody('C4 D4:2 | P:1 E4:0.5')).toEqual([
      { midi: 60, start: 0, dur: 1 },
      { midi: 62, start: 1, dur: 2 },
      { midi: 64, start: 4, dur: 0.5 },
    ]);
  });

  it('alle Lieder liegen im Tonumfang ihrer Stufe, rechts wie links', () => {
    for (const s of SONGS) {
      expect(s.notes.length).toBeGreaterThan(10);
      const [lo, hi] = LEVELS[s.level].ranges.treble;
      for (const n of s.notes) expect(n.midi >= lo && n.midi <= hi, `${s.title}: ${germanName(n.midi)}`).toBe(true);
      const [llo, lhi] = LEVELS[s.level].ranges.bass;
      for (const n of notesForHand(s, 'left')) expect(n.midi >= llo && n.midi <= lhi).toBe(true);
    }
  });

  it('Lieder sind vier Schläge pro Takt lang (Taktfehler finden)', () => {
    for (const s of SONGS) {
      const last = s.notes.at(-1)!;
      expect((last.start + last.dur) % 4, s.title).toBe(0);
    }
  });

  it('Wartemodus: Position hält am aktuellen Ton an', () => {
    const ses = new SongSession(parseMelody('C4 D4 E4'), 2);
    ses.advance(10, 60); // weit über den ersten Ton hinaus
    expect(ses.pos).toBe(0);
    expect(ses.waiting).toBe(true);
    expect(ses.play(62)).toBe('miss');
    expect(ses.pos).toBe(0);
    expect(ses.play(60)).toBe('hit');
    ses.advance(0.5, 60);
    expect(ses.pos).toBeCloseTo(0.5);
    expect(ses.waiting).toBe(false);
    // früh gespielt: springt zum Ton
    expect(ses.play(62)).toBe('hit');
    expect(ses.pos).toBe(1);
    expect(ses.play(64)).toBe('done');
    expect(ses.finished).toBe(true);
    expect(ses.play(64)).toBe('ignored');
    expect(ses.misses).toBe(1);
  });

  it('Sterne', () => {
    const notes = parseMelody(Array(20).fill('C4').join(' '));
    const s = new SongSession(notes);
    expect(s.stars()).toBe(3);
    s.misses = 2;
    expect(s.stars()).toBe(2);
    s.misses = 3;
    expect(s.stars()).toBe(1);
  });
});
