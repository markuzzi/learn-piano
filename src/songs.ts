// Liedmodus: Lieder als Notenfolgen, Parser und Spielablauf im Wartemodus (rein rechnerisch, testbar).
// Melodien: traditionelle Kinderlieder bzw. gemeinfreie Werke (Beethoven 1824, Pierpont 1857).
import type { Level } from './notes';

export interface SongNote {
  midi: number;
  start: number; // Schläge ab Liedbeginn
  dur: number; // Schläge
}

export interface Song {
  id: string;
  title: string;
  level: Level; // Tonumfang (rechte Hand)
  bpm: number; // Vorschlag
  notes: SongNote[];
}

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, H: 11 };

/** Notenname mit Oktave in MIDI, deutsch: "C4", "H3", "Fis4", "B3" (= erniedrigtes H). */
export function parseNoteName(s: string): number {
  const m = /^([A-H])(is|es|s)?(-?\d)$/.exec(s);
  if (!m) throw new Error(`Unbekannte Note: ${s}`);
  const [, letter, acc, oct] = m;
  const base = letter === 'B' ? 10 : PC[letter];
  if (base === undefined) throw new Error(`Unbekannte Note: ${s}`);
  const shift = acc === 'is' ? 1 : acc ? -1 : 0;
  return (Number(oct) + 1) * 12 + base + shift;
}

/**
 * Melodie-Text: Leerzeichen-getrennte Töne "Name[:Schläge]", Standard 1 Schlag; "|" (Taktstrich) wird ignoriert;
 * "P:2" ist eine Pause.
 */
export function parseMelody(text: string): SongNote[] {
  const out: SongNote[] = [];
  let t = 0;
  for (const tok of text.split(/\s+/).filter((x) => x && x !== '|')) {
    const [name, beats] = tok.split(':');
    const dur = beats ? Number(beats) : 1;
    if (!(dur > 0)) throw new Error(`Ungültige Dauer: ${tok}`);
    if (name !== 'P') out.push({ midi: parseNoteName(name), start: t, dur });
    t += dur;
  }
  return out;
}

const song = (id: string, title: string, level: Level, bpm: number, melody: string): Song => ({
  id,
  title,
  level,
  bpm,
  notes: parseMelody(melody),
});

export const SONGS: Song[] = [
  song(
    'haenschen',
    'Hänschen klein',
    'five',
    80,
    `G4 E4 E4:2 | F4 D4 D4:2 | C4 D4 E4 F4 | G4 G4 G4:2 |
     G4 E4 E4:2 | F4 D4 D4:2 | C4 E4 G4 G4 | C4:4 |
     D4 D4 D4 D4 | D4 E4 F4:2 | E4 E4 E4 E4 | E4 F4 G4:2 |
     G4 E4 E4:2 | F4 D4 D4:2 | C4 E4 G4 G4 | C4:4`,
  ),
  song(
    'ode',
    'Ode an die Freude',
    'five',
    80,
    `E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2 |
     E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2`,
  ),
  song(
    'jingle',
    'Jingle Bells (Refrain)',
    'five',
    100,
    `E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:0.5 | E4:4 |
     F4 F4 F4:1.5 F4:0.5 | F4 E4 E4 E4:0.5 E4:0.5 | E4 D4 D4 E4 | D4:2 G4:2 |
     E4 E4 E4:2 | E4 E4 E4:2 | E4 G4 C4:1.5 D4:0.5 | E4:4 |
     F4 F4 F4:1.5 F4:0.5 | F4 E4 E4 E4:0.5 E4:0.5 | G4 G4 F4 D4 | C4:4`,
  ),
  song(
    'entchen',
    'Alle meine Entchen',
    'octave',
    90,
    `C4 D4 E4 F4 | G4:2 G4:2 | A4 A4 A4 A4 | G4:4 | A4 A4 A4 A4 | G4:4 |
     F4 F4 F4 F4 | E4:2 E4:2 | D4 D4 D4 D4 | C4:4`,
  ),
  song(
    'weihnachtsmann',
    'Morgen kommt der Weihnachtsmann',
    'octave',
    90,
    `C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2 |
     G4 G4 F4 F4 | E4 E4 D4:2 | G4 G4 F4 F4 | E4 E4 D4:2 |
     C4 C4 G4 G4 | A4 A4 G4:2 | F4 F4 E4 E4 | D4 D4 C4:2`,
  ),
];

export type Hand = 'right' | 'left';

/** Linke Hand: eine Oktave tiefer (Fünf-Finger-Lage LH = C3–G3). */
export function notesForHand(s: Song, hand: Hand): SongNote[] {
  return hand === 'left' ? s.notes.map((n) => ({ ...n, midi: n.midi - 12 })) : s.notes;
}

export type PlayResult = 'hit' | 'miss' | 'done' | 'ignored';

/**
 * Wartemodus: Die Liedposition läuft im Tempo, hält aber am Beginn des aktuellen Tons an,
 * bis er gespielt wurde. Falsche Töne zählen als Fehler, die Position bleibt stehen.
 */
export class SongSession {
  index = 0;
  pos: number; // aktuelle Position in Schlägen
  misses = 0;
  hits = 0;
  finished = false;

  constructor(
    readonly notes: SongNote[],
    readonly leadIn = 4, // Schläge Vorlauf, bis der erste Ton unten ankommt
  ) {
    this.pos = -leadIn;
  }

  get current(): SongNote | undefined {
    return this.notes[this.index];
  }

  /** Wartet das Lied gerade auf den aktuellen Ton? */
  get waiting(): boolean {
    return !!this.current && this.pos >= this.current.start;
  }

  /** dt Sekunden vorrücken. */
  advance(dt: number, bpm: number) {
    if (this.finished) return;
    const next = this.pos + (dt * bpm) / 60;
    const cur = this.current;
    this.pos = cur ? Math.min(next, cur.start) : next;
  }

  play(midi: number): PlayResult {
    const cur = this.current;
    if (this.finished || !cur) return 'ignored';
    if (midi !== cur.midi) {
      this.misses++;
      return 'miss';
    }
    this.hits++;
    this.pos = Math.max(this.pos, cur.start); // früh gespielt: Position springt zum Ton
    this.index++;
    if (this.index >= this.notes.length) {
      this.finished = true;
      return 'done';
    }
    return 'hit';
  }

  /** 3 Sterne ohne Fehler, 2 bei höchstens 10 % Fehlern (mind. 2 erlaubt), sonst 1. */
  stars(): 1 | 2 | 3 {
    if (this.misses === 0) return 3;
    if (this.misses <= Math.max(2, Math.round(this.notes.length * 0.1))) return 2;
    return 1;
  }
}
