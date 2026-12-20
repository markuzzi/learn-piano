// Liedmodus: Lieder als Notenfolgen, Parser und Spielablauf im Wartemodus (rein rechnerisch, testbar).
// Melodien: traditionelle Kinderlieder bzw. gemeinfreie Werke (Beethoven 1824, Pierpont 1857).
// Lieder aus Lehrbüchern (geschützte Bearbeitungen) gehören NICHT hierher, sondern in „Eigene Lieder“ (own-songs.ts).
import type { Level } from './notes';

export type Hand = 'right' | 'left';
/** Was geübt wird: eine Hand oder beide (bei zweihändigen Liedern). */
export type HandChoice = Hand | 'both';

export interface SongNote {
  midi: number;
  start: number; // Schläge ab Liedbeginn
  dur: number; // Schläge
  hand: Hand;
}

export interface Song {
  id: string;
  title: string;
  level: Level; // Tonumfang
  bpm: number; // Vorschlag
  beatsPerBar: number;
  twoHands: boolean;
  notes: SongNote[]; // nach Beginn sortiert
  own?: boolean; // eigenes Lied (nur lokal gespeichert)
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
export function parseMelody(text: string, hand: Hand = 'right'): SongNote[] {
  const out: SongNote[] = [];
  let t = 0;
  for (const tok of text.split(/\s+/).filter((x) => x && x !== '|')) {
    const [name, beats] = tok.split(':');
    const dur = beats ? Number(beats) : 1;
    if (!(dur > 0)) throw new Error(`Ungültige Dauer: ${tok}`);
    if (name !== 'P') out.push({ midi: parseNoteName(name), start: t, dur, hand });
    t += dur;
  }
  return out;
}

const song = (id: string, title: string, level: Level, bpm: number, melody: string): Song => ({
  id,
  title,
  level,
  bpm,
  beatsPerBar: 4,
  twoHands: false,
  notes: parseMelody(melody),
});

/** Zweihändiges Lied aus zwei Stimmen (rechte Hand, linke Hand). */
export function twoHandSong(
  id: string,
  title: string,
  level: Level,
  bpm: number,
  beatsPerBar: number,
  right: string,
  left: string,
): Song {
  const notes = [...parseMelody(right, 'right'), ...parseMelody(left, 'left')].sort(
    (a, b) => a.start - b.start || (a.hand === b.hand ? 0 : a.hand === 'left' ? -1 : 1),
  );
  return { id, title, level, bpm, beatsPerBar, twoHands: true, notes };
}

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

export interface PlayNote extends SongNote {
  required: boolean; // muss gespielt werden (sonst nur angezeigt)
}

/**
 * Noten für die gewählte Hand.
 * Einhändige Lieder: „links“ spielt eine Oktave tiefer (Fünf-Finger-Lage LH = C3–G3), „beide“ = rechts.
 * Zweihändige Lieder: die andere Hand wird nur angezeigt.
 */
export function notesForHand(s: Song, choice: HandChoice): PlayNote[] {
  if (!s.twoHands) {
    return s.notes.map((n) =>
      choice === 'left' ? { ...n, midi: n.midi - 12, hand: 'left', required: true } : { ...n, required: true },
    );
  }
  return s.notes.map((n) => ({ ...n, required: choice === 'both' || n.hand === choice }));
}

export type PlayResult = 'hit' | 'miss' | 'done' | 'ignored';

interface Step {
  start: number;
  open: Set<number>; // Indizes in notes, die noch gespielt werden müssen
}

/**
 * Wartemodus: Die Liedposition läuft im Tempo, hält aber am Beginn des aktuellen Schritts an, bis alle
 * seine Pflichttöne gespielt wurden (gleichzeitige Töne nacheinander, in beliebiger Reihenfolge).
 * Falsche Töne zählen als Fehler, die Position bleibt stehen.
 */
export class SongSession {
  pos: number; // aktuelle Position in Schlägen
  misses = 0;
  hits = 0;
  finished = false;
  readonly notes: PlayNote[];
  private steps: Step[] = [];
  private stepIndex = 0;
  private played = new Set<number>();

  constructor(
    notes: (SongNote & { required?: boolean })[],
    readonly leadIn = 4, // Schläge Vorlauf, bis der erste Ton unten ankommt
  ) {
    this.notes = notes.map((n) => ({ ...n, required: n.required ?? true }));
    this.pos = -leadIn;
    this.notes.forEach((n, i) => {
      if (!n.required) return;
      const last = this.steps[this.steps.length - 1];
      if (last && Math.abs(last.start - n.start) < 1e-6) last.open.add(i);
      else this.steps.push({ start: n.start, open: new Set([i]) });
    });
    if (!this.steps.length) this.finished = true;
  }

  /** Anzahl Pflichttöne */
  get total(): number {
    return this.notes.filter((n) => n.required).length;
  }

  private get step(): Step | undefined {
    return this.steps[this.stepIndex];
  }

  /** Noch zu spielende Töne des aktuellen Schritts */
  get currentNotes(): PlayNote[] {
    const st = this.step;
    return st ? [...st.open].map((i) => this.notes[i]) : [];
  }

  /** erster offener Ton (für Anzeige) */
  get current(): PlayNote | undefined {
    return this.currentNotes[0];
  }

  /** Index ist gespielt (oder als Begleitung bereits vorbei)? */
  isDone(i: number): boolean {
    return this.played.has(i);
  }

  isCurrent(i: number): boolean {
    return !!this.step?.open.has(i);
  }

  /** Wartet das Lied gerade auf den aktuellen Schritt? */
  get waiting(): boolean {
    return !!this.step && this.pos >= this.step.start;
  }

  /** dt Sekunden vorrücken. */
  advance(dt: number, bpm: number) {
    if (this.finished) return;
    const next = this.pos + (dt * bpm) / 60;
    const st = this.step;
    this.pos = st ? Math.min(next, st.start) : next;
  }

  play(midi: number): PlayResult {
    const st = this.step;
    if (this.finished || !st) return 'ignored';
    const hit = [...st.open].find((i) => this.notes[i].midi === midi);
    if (hit === undefined) {
      this.misses++;
      return 'miss';
    }
    this.hits++;
    st.open.delete(hit);
    this.played.add(hit);
    this.pos = Math.max(this.pos, st.start); // früh gespielt: Position springt zum Ton
    if (st.open.size) return 'hit';
    this.stepIndex++;
    if (this.stepIndex >= this.steps.length) {
      this.finished = true;
      return 'done';
    }
    return 'hit';
  }

  /** Fortschritt für die Anzeige: Pflichttöne gespielt */
  get progress(): number {
    return this.hits;
  }

  /** 3 Sterne ohne Fehler, 2 bei höchstens 10 % Fehlern (mind. 2 erlaubt), sonst 1. */
  stars(): 1 | 2 | 3 {
    if (this.misses === 0) return 3;
    if (this.misses <= Math.max(2, Math.round(this.total * 0.1))) return 2;
    return 1;
  }
}
