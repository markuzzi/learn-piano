import { describe, expect, it } from 'vitest';
import { LEVELS, germanName } from '../src/notes';
import { FlowSession, SONGS, SongSession, notesForHand, parseMelody, parseNoteName, twoHandSong } from '../src/songs';
import { decodeDef, defToSong, encodeDef, validateDef } from '../src/own-songs';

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
      { midi: 60, start: 0, dur: 1, hand: 'right' },
      { midi: 62, start: 1, dur: 2, hand: 'right' },
      { midi: 64, start: 4, dur: 0.5, hand: 'right' },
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

  it('Lieder enden auf vollem Takt (Taktfehler finden)', () => {
    for (const s of SONGS) {
      const last = s.notes.at(-1)!;
      expect((last.start + last.dur) % s.beatsPerBar, s.title).toBe(0);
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

  // kleines zweihändiges Beispiel im 3/4-Takt: Hände wechseln sich ab, im letzten Takt gleichzeitig
  const duo = twoHandSong('t', 'Test', 'five', 80, 3, 'P:1 C4 D4 | E4:3 | C4:3', 'G3 P:2 | P:1 C3 G3 | C3:3');

  it('zweihändig: Stimmen zusammengeführt, nach Zeit sortiert, Hand gemerkt', () => {
    expect(duo.twoHands).toBe(true);
    expect(duo.notes.map((n) => `${germanName(n.midi)}${n.hand[0]}@${n.start}`)).toEqual([
      'G3l@0', 'C4r@1', 'D4r@2', 'E4r@3', 'C3l@4', 'G3l@5', 'C3l@6', 'C4r@6',
    ]);
  });

  it('beide Hände: gleichzeitige Töne nacheinander in beliebiger Reihenfolge', () => {
    const ses = new SongSession(notesForHand(duo, 'both'));
    expect(ses.total).toBe(8);
    for (const m of [55, 60, 62, 64, 48, 55]) expect(ses.play(m)).toBe('hit');
    ses.advance(60, 80);
    expect(ses.currentNotes.map((n) => n.midi).sort()).toEqual([48, 60]);
    expect(ses.play(60)).toBe('hit'); // erst rechts …
    expect(ses.currentNotes.map((n) => n.midi)).toEqual([48]);
    expect(ses.play(60)).toBe('miss'); // derselbe Ton nochmal zählt nicht
    expect(ses.play(48)).toBe('done'); // … dann links
  });

  it('nur eine Hand eines zweihändigen Lieds: die andere wird nur angezeigt', () => {
    const r = new SongSession(notesForHand(duo, 'right'));
    expect(r.total).toBe(4);
    expect(r.notes.filter((n) => !n.required).every((n) => n.hand === 'left')).toBe(true);
    for (const m of [60, 62, 64]) expect(r.play(m)).toBe('hit');
    expect(r.play(60)).toBe('done');
    const l = new SongSession(notesForHand(duo, 'left'));
    expect(l.total).toBe(4);
    expect(l.play(55)).toBe('hit');
  });

  it('einhändiges Lied mit linker Hand: eine Oktave tiefer', () => {
    const n = notesForHand(SONGS[0], 'left');
    expect(n[0].midi).toBe(SONGS[0].notes[0].midi - 12);
    expect(n.every((x) => x.hand === 'left' && x.required)).toBe(true);
  });
});

describe('Eigene Lieder', () => {
  const def = { title: 'Übung für Linke & Rechte', bpm: 90, beatsPerBar: 3, right: 'P:1 C4 D4 | E4:3', left: 'G3 P:2 | P:3' };

  it('Link-Kodierung übersteht Umlaute und Sonderzeichen', () => {
    const code = encodeDef(def);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeDef(code)).toEqual(def);
  });

  it('Prüfung und Umwandlung', () => {
    expect(validateDef({ ...def, id: 'x' })).toBeNull();
    expect(validateDef({ ...def, id: 'x', title: ' ' })).toMatch(/Titel/);
    expect(validateDef({ ...def, id: 'x', right: 'C4 X9' })).toMatch(/Unbekannte Note/);
    expect(validateDef({ ...def, id: 'x', bpm: 5 })).toMatch(/Tempo/);
    const s = defToSong({ ...def, id: 'abc' });
    expect(s.id).toBe('own:abc');
    expect(s.own && s.twoHands).toBe(true);
    expect(defToSong({ ...def, id: 'abc', left: '' }).twoHands).toBe(false);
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

describe('Durchlaufmodus', () => {
  const mk = () => new FlowSession(parseMelody('C4 D4 E4 F4'), 0); // bei 60 BPM: 1 Schlag = 1000 ms
  const run = (s: FlowSession, sec: number) => {
    for (let t = 0; t < sec; t += 0.05) s.advance(0.05, 60);
  };

  it('läuft weiter und bewertet nach Genauigkeit', () => {
    const s = mk();
    run(s, 0.05); // pos ≈ 0.05
    expect(s.play(60, 0.05, 60)).toMatchObject({ result: 'hit', grade: 'perfect', errMs: 50 });
    expect(s.play(62, 0.85, 60)).toMatchObject({ grade: 'good', errMs: -150 });
    expect(s.play(64, 2.25, 60)).toMatchObject({ grade: 'late', errMs: 250 });
    expect(s.play(65, 3.4, 60)).toMatchObject({ result: 'miss' }); // außerhalb des Fensters → falsch
    expect(s.wrong).toBe(1);
  });

  it('verpasste Töne nach dem Fenster, Lied endet ohne Warten', () => {
    const s = mk();
    run(s, 5);
    expect(s.finished).toBe(true);
    expect(s.count('missed')).toBe(4);
    expect(s.score()).toBe(0);
  });

  it('gleicher Ton zweimal: jeder Anschlag nimmt die nächstliegende offene Note', () => {
    const s = new FlowSession(parseMelody('E4 E4 E4:2'), 0);
    expect(s.play(64, 0.02, 60).index).toBe(0);
    expect(s.play(64, 0.97, 60).index).toBe(1);
    expect(s.play(64, 1.05, 60).result).toBe('miss'); // Note 1 schon gespielt, Note 2 noch außerhalb (±320 ms)
    expect(s.play(64, 1.95, 60)).toMatchObject({ index: 2, grade: 'perfect', errMs: -50 });
  });

  it('Exaktheit, mittlere Abweichung und Sterne', () => {
    const s = mk();
    s.play(60, 0.0, 60);
    s.play(62, 1.1, 60); // 100 ms > 90 ms → gut
    s.play(64, 2.0, 60);
    s.play(65, 3.0, 60);
    expect(s.count('perfect')).toBe(3);
    expect(s.count('good')).toBe(1);
    expect(s.score()).toBe(94);
    expect(s.meanErrMs()).toBe(25);
    expect(s.stars()).toBe(3);
    s.play(67, 3.0, 60); // falscher Ton
    expect(s.score()).toBe(88);
    expect(s.stars()).toBe(2);
  });

  it('nur Pflichttöne zählen (andere Hand)', () => {
    const duo2 = twoHandSong('t', 'Test', 'five', 60, 3, 'C4:3', 'P:1 C3 G2');
    const s = new FlowSession(notesForHand(duo2, 'right'), 0);
    expect(s.total).toBe(1);
    expect(s.play(48, 1, 60).result).toBe('miss');
  });
});
