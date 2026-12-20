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

// ---------------------------------------------------------------------------------------------
// Durchlaufmodus: Das Lied läuft im Tempo weiter. Jeder Pflichtton hat ein Zeitfenster; wird er darin
// gespielt, zählt er – je genauer, desto mehr Punkte. Nicht gespielte Töne gelten nach dem Fenster als verpasst.

export type Grade = 'perfect' | 'good' | 'early' | 'late' | 'missed';

export const GRADE_TEXT: Record<Grade, string> = {
  perfect: 'Perfekt',
  good: 'Gut',
  early: 'Früh',
  late: 'Spät',
  missed: 'Verpasst',
};

const GRADE_POINTS: Record<Grade, number> = { perfect: 100, good: 75, early: 50, late: 50, missed: 0 };
const WRONG_PENALTY = 25;

export interface Timing {
  perfectMs: number;
  goodMs: number;
  windowMs: number; // so weit vor/nach dem Notenbeginn wird ein Ton noch angenommen
}

export const DEFAULT_TIMING: Timing = { perfectMs: 90, goodMs: 180, windowMs: 320 };

export interface FlowHit {
  result: 'hit' | 'miss' | 'ignored'; // miss = falscher Ton (keine passende Note im Fenster)
  index?: number;
  grade?: Grade;
  errMs?: number; // positiv = zu spät
}

export class FlowSession {
  pos: number;
  finished = false;
  wrong = 0;
  readonly notes: PlayNote[];
  readonly results = new Map<number, { grade: Grade; errMs: number }>();
  private required: number[];
  private end: number;
  private bpm = 80;

  constructor(
    notes: (SongNote & { required?: boolean })[],
    readonly leadIn = 4,
    readonly timing: Timing = DEFAULT_TIMING,
  ) {
    this.notes = notes.map((n) => ({ ...n, required: n.required ?? true }));
    this.pos = -leadIn;
    this.required = this.notes.flatMap((n, i) => (n.required ? [i] : []));
    this.end = Math.max(0, ...this.notes.map((n) => n.start + n.dur));
    if (!this.required.length) this.finished = true;
  }

  get total() {
    return this.required.length;
  }

  private beatsFromMs(ms: number) {
    return (ms / 60000) * this.bpm;
  }

  private msFromBeats(b: number) {
    return (b * 60000) / this.bpm;
  }

  /** dt Sekunden vorrücken; abgelaufene Töne werden als verpasst gewertet. */
  advance(dt: number, bpm: number) {
    if (this.finished) return;
    this.bpm = bpm;
    this.pos += (dt * bpm) / 60;
    const win = this.beatsFromMs(this.timing.windowMs);
    for (const i of this.required) {
      if (!this.results.has(i) && this.pos - this.notes[i].start > win) this.results.set(i, { grade: 'missed', errMs: 0 });
    }
    if (this.results.size === this.required.length && this.pos >= this.end) this.finished = true;
  }

  /**
   * Gespielter Ton zur Liedposition `at` (Schläge; Standard: jetzt).
   * Nimmt die nächstliegende offene Note gleicher Höhe im Zeitfenster.
   */
  play(midi: number, at: number = this.pos, bpm: number = this.bpm): FlowHit {
    if (this.finished) return { result: 'ignored' };
    this.bpm = bpm;
    const win = this.beatsFromMs(this.timing.windowMs);
    let best = -1;
    for (const i of this.required) {
      if (this.results.has(i) || this.notes[i].midi !== midi) continue;
      const d = Math.abs(at - this.notes[i].start);
      if (d <= win && (best < 0 || d < Math.abs(at - this.notes[best].start))) best = i;
    }
    if (best < 0) {
      this.wrong++;
      return { result: 'miss' };
    }
    const errMs = Math.round(this.msFromBeats(at - this.notes[best].start));
    const a = Math.abs(errMs);
    const grade: Grade = a <= this.timing.perfectMs ? 'perfect' : a <= this.timing.goodMs ? 'good' : errMs < 0 ? 'early' : 'late';
    this.results.set(best, { grade, errMs });
    return { result: 'hit', index: best, grade, errMs };
  }

  isDone(i: number) {
    const r = this.results.get(i);
    return !!r && r.grade !== 'missed';
  }

  isMissed(i: number) {
    return this.results.get(i)?.grade === 'missed';
  }

  /** offen und gerade im Zeitfenster */
  isCurrent(i: number) {
    if (!this.notes[i].required || this.results.has(i)) return false;
    return Math.abs(this.pos - this.notes[i].start) <= this.beatsFromMs(this.timing.windowMs);
  }

  get currentNotes(): PlayNote[] {
    return this.required.filter((i) => this.isCurrent(i)).map((i) => this.notes[i]);
  }

  get waiting() {
    return false;
  }

  get progress() {
    return this.results.size;
  }

  get misses() {
    return this.wrong + this.count('missed');
  }

  count(g: Grade) {
    let n = 0;
    for (const r of this.results.values()) if (r.grade === g) n++;
    return n;
  }

  /** Exaktheit 0–100 %: Punkte je Ton (Perfekt 100, Gut 75, Früh/Spät 50, verpasst 0), falsche Töne −25. */
  score(): number {
    if (!this.total) return 100;
    let pts = 0;
    for (const r of this.results.values()) pts += GRADE_POINTS[r.grade];
    return Math.max(0, Math.round((pts - this.wrong * WRONG_PENALTY) / this.total));
  }

  /** Exaktheit der bisher gewerteten Töne (für die Live-Anzeige) */
  scoreSoFar(): number {
    if (!this.results.size) return 100;
    let pts = 0;
    for (const r of this.results.values()) pts += GRADE_POINTS[r.grade];
    return Math.max(0, Math.round((pts - this.wrong * WRONG_PENALTY) / this.results.size));
  }

  /** mittlere Abweichung der getroffenen Töne in ms (positiv = im Mittel zu spät) */
  meanErrMs(): number | null {
    const hits = [...this.results.values()].filter((r) => r.grade !== 'missed');
    if (!hits.length) return null;
    return Math.round(hits.reduce((s, r) => s + r.errMs, 0) / hits.length);
  }

  stars(): 1 | 2 | 3 {
    const s = this.score();
    return s >= 90 ? 3 : s >= 70 ? 2 : 1;
  }
}
