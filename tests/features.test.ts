import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { accTask, intervalName, intervalTask, noteKey, noteWeight, recordNote, spelledName, vexSpelled, weakTask, weakest, type NoteStats } from '../src/exercises';
import { calendar, dayStreak, emptyPractice, goalReached, minutesOn, touch } from '../src/practice';
import { CLASSICS, SONGS, barCount, sightSong, sliceSong, type SightKind } from '../src/songs';
import { germanSpelled, musicXmlToSong, parseXml } from '../src/musicxml';
import { isZip, mxlToXml } from '../src/unzip';
import { validateDef, defToSong } from '../src/own-songs';
import { isWhite } from '../src/notes';

const seq = (xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};
const lcg = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

describe('Problemnoten', () => {
  it('Fehler und langsame Antworten erhöhen das Gewicht', () => {
    let s: NoteStats = {};
    for (let i = 0; i < 6; i++) s = recordNote(s, 'treble', 60, true, 700);
    for (let i = 0; i < 6; i++) s = recordNote(s, 'treble', 65, i % 2 === 0, 900);
    for (let i = 0; i < 6; i++) s = recordNote(s, 'treble', 67, true, 3500);
    const w = (m: number) => noteWeight(s[noteKey('treble', m)]);
    expect(w(65)).toBeGreaterThan(w(60) * 3);
    expect(w(67)).toBeGreaterThan(w(60) * 2);
    expect(noteWeight(undefined)).toBe(2);
    expect(weakest(s).map((x) => x.midi)).toEqual([65, 67]);
  });
  it('zieht schwache Noten häufiger und nie dieselbe zweimal', () => {
    let s: NoteStats = {};
    for (const m of [60, 62, 64, 67]) for (let i = 0; i < 8; i++) s = recordNote(s, 'treble', m, true, 600);
    for (let i = 0; i < 8; i++) s = recordNote(s, 'treble', 65, false, 600);
    const rnd = lcg(7);
    const count: Record<number, number> = {};
    let prev;
    for (let i = 0; i < 2000; i++) {
      const t = weakTask('treble', 'five', s, prev, rnd);
      expect(prev && prev.midi === t.midi).toBeFalsy();
      count[t.midi] = (count[t.midi] ?? 0) + 1;
      prev = t;
    }
    expect(count[65]).toBeGreaterThan(count[60] * 2);
    expect(Object.keys(count).length).toBe(5);
  });
  it('alte Ergebnisse verblassen', () => {
    let s: NoteStats = {};
    for (let i = 0; i < 10; i++) s = recordNote(s, 'bass', 48, false, 800);
    const before = noteWeight(s[noteKey('bass', 48)]);
    for (let i = 0; i < 60; i++) s = recordNote(s, 'bass', 48, true, 800);
    expect(s[noteKey('bass', 48)].n).toBeLessThanOrEqual(20.01);
    expect(noteWeight(s[noteKey('bass', 48)])).toBeLessThan(before / 4);
  });
});

describe('Vorzeichen und Intervalle', () => {
  it('Schreibweise', () => {
    expect(spelledName(61, 1)).toBe('Cis4');
    expect(spelledName(61, -1)).toBe('Des4');
    expect(spelledName(70, -1)).toBe('B4');
    expect(spelledName(70, 1)).toBe('Ais4');
    expect(spelledName(71)).toBe('H4');
    expect(vexSpelled(61, -1)).toEqual({ key: 'db/4', acc: 'b' });
    expect(vexSpelled(70, 1)).toEqual({ key: 'a#/4', acc: '#' });
    expect(vexSpelled(60)).toEqual({ key: 'c/4', acc: null });
  });
  it('Vorzeichen-Aufgaben liegen im Bereich, schwarze Tasten haben ein Vorzeichen', () => {
    const rnd = lcg(3);
    let black = 0;
    for (let i = 0; i < 300; i++) {
      const t = accTask('mixed', 'octave', undefined, rnd);
      const [lo, hi] = t.clef === 'treble' ? [60, 72] : [48, 60];
      expect(t.midi).toBeGreaterThanOrEqual(lo);
      expect(t.midi).toBeLessThanOrEqual(hi);
      if (isWhite(t.midi)) expect(t.alt).toBeUndefined();
      else {
        black++;
        expect(Math.abs(t.alt!)).toBe(1);
      }
    }
    expect(black).toBeGreaterThan(150);
  });
  it('Intervallnamen', () => {
    expect(intervalName(60, 64)).toBe('Terz aufwärts');
    expect(intervalName(67, 60)).toBe('Quinte abwärts');
    expect(intervalName(60, 72)).toBe('Oktave aufwärts');
    expect(intervalName(71, 72)).toBe('Sekunde aufwärts');
  });
  it('Intervall-Aufgaben: zwei verschiedene Stammtöne, höchstens eine Oktave', () => {
    const rnd = lcg(11);
    for (let i = 0; i < 300; i++) {
      const t = intervalTask('bass', 'wide', undefined, rnd);
      expect(t.next).toBeDefined();
      expect(t.next).not.toBe(t.midi);
      expect(isWhite(t.midi) && isWhite(t.next!)).toBe(true);
      expect(Math.abs(t.next! - t.midi)).toBeLessThanOrEqual(12);
    }
  });
});

describe('Übungszeit', () => {
  it('zählt kurze Abstände, keine langen Pausen', () => {
    let p = emptyPractice();
    p = touch(p, 1000, '2026-01-05');
    p = touch(p, 11000, '2026-01-05'); // +10 s
    p = touch(p, 200000, '2026-01-05'); // Pause -> nur Anschlag
    expect(p.days['2026-01-05']).toBeCloseTo(3 + 10 + 3);
  });
  it('Tagesziel, Serie und Kalender', () => {
    const p = { ...emptyPractice(), goalMin: 10, days: { '2026-01-05': 600, '2026-01-06': 900, '2026-01-07': 300, '2026-01-03': 700 } };
    expect(goalReached(p, '2026-01-05')).toBe(true);
    expect(goalReached(p, '2026-01-07')).toBe(false);
    expect(minutesOn(p, '2026-01-06')).toBe(15);
    expect(dayStreak(p, new Date(2026, 0, 7))).toBe(2); // heute noch offen: Serie der Vortage bleibt
    expect(dayStreak(p, new Date(2026, 0, 6))).toBe(2);
    expect(dayStreak(p, new Date(2026, 0, 9))).toBe(0);
    const cal = calendar(p, new Date(2026, 0, 7), 2); // Mittwoch
    expect(cal.length).toBe(2);
    expect(cal[1][0].key).toBe('2026-01-05');
    expect(cal[1][2].today).toBe(true);
    expect(cal[1][3].future).toBe(true);
    expect(cal[0][5].key).toBe('2026-01-03');
    expect(cal[0][5].reached).toBe(true);
  });
});

describe('Abschnitte und Blattspiel', () => {
  it('Taktausschnitt', () => {
    const ode = SONGS.find((s) => s.id === 'ode')!;
    expect(barCount(ode)).toBe(Math.ceil(Math.max(...ode.notes.map((n) => n.start + n.dur)) / 4));
    const cut = sliceSong(ode, 3, 4);
    expect(cut.id).toBe('ode@3-4');
    expect(Math.min(...cut.notes.map((n) => n.start))).toBe(0);
    expect(Math.max(...cut.notes.map((n) => n.start + n.dur))).toBeLessThanOrEqual(8);
    expect(cut.notes.map((n) => n.midi)).toEqual(ode.notes.filter((n) => n.start >= 8 && n.start < 16).map((n) => n.midi));
    expect(sliceSong(ode, 1, barCount(ode))).toBe(ode);
    const elise = CLASSICS.find((s) => s.id === 'elise')!;
    expect(barCount(sliceSong(elise, 2, 5))).toBe(4);
  });
  it('Blattspiel: acht volle Takte, Stammtöne im Bereich, Schluss auf C', () => {
    for (const kind of ['five', 'octave', 'wide', 'both'] as SightKind[]) {
      for (let seed = 1; seed < 40; seed++) {
        const s = sightSong(kind, lcg(seed));
        const rh = s.notes.filter((n) => n.hand === 'right');
        expect(rh.reduce((a, n) => a + n.dur, 0)).toBe(32);
        let t = 0;
        for (const n of rh) {
          expect(n.start).toBeCloseTo(t);
          t += n.dur;
          expect(isWhite(n.midi)).toBe(true);
          // kein Ton über den Taktstrich
          expect(Math.floor(n.start / 4)).toBe(Math.floor((n.start + n.dur - 0.001) / 4));
        }
        const hi = { five: 67, octave: 72, wide: 77, both: 72 }[kind];
        expect(Math.min(...rh.map((n) => n.midi))).toBeGreaterThanOrEqual(60);
        expect(Math.max(...rh.map((n) => n.midi))).toBeLessThanOrEqual(hi);
        expect(rh[rh.length - 1].midi % 12).toBe(0);
        expect(s.twoHands).toBe(kind === 'both');
        if (kind === 'both') expect(s.notes.filter((n) => n.hand === 'left').reduce((a, n) => a + n.dur, 0)).toBe(32);
      }
    }
    expect(sightSong('five', seq([0.1, 0.5, 0.9])).notes).not.toEqual(sightSong('five', seq([0.7, 0.2, 0.4])).notes);
  });
});

describe('MusicXML', () => {
  const xml = readFileSync(new URL('./fixtures/klein.musicxml', import.meta.url), 'utf8');
  it('XML-Leser', () => {
    const d = parseXml('<?xml version="1.0"?><!-- k --><a x="1" y=\'&lt;2\'><b/>T&amp;t<c>z</c></a>');
    const a = d.children[0];
    expect(a.name).toBe('a');
    expect(a.attrs).toEqual({ x: '1', y: '<2' });
    expect(a.children.map((c) => c.name)).toEqual(['b', 'c']);
    expect(a.text).toBe('T&t');
  });
  it('Schreibweise', () => {
    expect(germanSpelled('B', -1, 4)).toBe('B4');
    expect(germanSpelled('B', 0, 4)).toBe('H4');
    expect(germanSpelled('E', -1, 4)).toBe('Es4');
    expect(germanSpelled('A', -1, 3)).toBe('As3');
    expect(germanSpelled('F', 1, 4)).toBe('Fis4');
    expect(germanSpelled('G', -1, 4)).toBe('Ges4');
    expect(germanSpelled('F', 2, 4)).toBe('G4');
  });
  it('Auftakt, Hände, Haltebogen, Akkord, Vorschlag, Tonart', () => {
    const { def, notes } = musicXmlToSong(xml, 'x');
    expect(def.title).toBe('Kleines Stück & Test');
    expect(def.meter).toBe('3/4');
    expect(def.beatsPerBar).toBe(3);
    expect(def.key).toBe('F');
    expect(def.bpm).toBe(70);
    expect(def.right).toBe('P:2 C5 | B4:0.5 A4:0.5 Fis4:3 P:1 Es4');
    expect(def.left).toBe('P:3 | F3:3 | C3:2 H2');
    expect(notes.join(' ')).toMatch(/1 Akkorde/);
    expect(notes.join(' ')).toMatch(/1 Vorschläge/);
    expect(validateDef({ ...def, id: 'x' })).toBeNull();
    const song = defToSong({ ...def, id: 'x' });
    expect(song.twoHands).toBe(true);
    expect(song.notes.find((n) => n.midi === 70)!.alt).toBe(-1);
  });
  it('komprimierte .mxl-Datei', async () => {
    const b = readFileSync(new URL('./fixtures/klein.mxl', import.meta.url));
    const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    expect(isZip(buf)).toBe(true);
    const text = await mxlToXml(buf);
    expect(musicXmlToSong(text, 'x').def.right).toBe(musicXmlToSong(xml, 'x').def.right);
  });
  it('Fehlermeldungen', () => {
    expect(() => musicXmlToSong('<a/>', 'x')).toThrow(/score-partwise/);
    expect(() => musicXmlToSong('<score-partwise><part><measure/></part></score-partwise>', 'x')).toThrow(/keine Noten/);
  });
});

import { IDLE_MS, shouldHold } from '../src/ui/wakelock';
describe('Bildschirm anlassen', () => {
  it('nur bei kürzlicher Aktivität', () => {
    expect(shouldHold(true, 1000, 1000 + IDLE_MS - 1)).toBe(true);
    expect(shouldHold(true, 1000, 1000 + IDLE_MS)).toBe(false);
    expect(shouldHold(false, 1000, 2000)).toBe(false);
    expect(shouldHold(true, 0, 2000)).toBe(false);
  });
});
