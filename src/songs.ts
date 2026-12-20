// Liedmodus: Lieder als Notenfolgen, Parser und Spielablauf im Wartemodus (rein rechnerisch, testbar).
// Melodien: traditionelle Kinderlieder bzw. gemeinfreie Werke (Beethoven 1824, Pierpont 1857).
// Lieder aus Lehrbüchern (geschützte Bearbeitungen) gehören NICHT hierher, sondern in „Eigene Lieder“ (own-songs.ts).
import type { Level } from './notes';
import { MUTOPIA } from './mutopia-songs';

export type Hand = 'right' | 'left';
/** Was geübt wird: eine Hand oder beide (bei zweihändigen Liedern). */
export type HandChoice = Hand | 'both';

export interface SongNote {
  midi: number;
  start: number; // Schläge ab Liedbeginn
  dur: number; // Schläge
  hand: Hand;
  alt?: number; // Schreibweise: +1 = erhöht (♯), −1 = erniedrigt (♭), 0 = Stammton
  finger?: number; // Fingersatz 1–5 (1 = Daumen)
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
  classic?: boolean; // klassisches Stück (gemeinfrei), Tonumfang der ganzen Bildschirm-Klaviatur
  info?: string; // Komponist, Quelle, Bearbeitung
  meter?: string; // Taktangabe, falls nicht x/4 (z. B. 3/8)
  key?: string; // Tonart für die Vorzeichnung im Notenblatt (z. B. 'G', 'Dm', 'Bb')
  keepStaves?: boolean; // Notenblatt: linke Hand immer im unteren System (Technik-Übungen)
  flats?: boolean; // im Notenblatt mit ♭ statt ♯ schreiben (Lied enthält B, Es, As …)
}

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, H: 11 };

/** Notenname mit Oktave in MIDI, deutsch: "C4", "H3", "Fis4", "B3" (= erniedrigtes H). */
export function parseNoteName(s: string): number {
  return parseNote(s).midi;
}

/** wie parseNoteName, zusätzlich die Schreibweise (alt: +1 = ♯, −1 = ♭) */
export function parseNote(s: string): { midi: number; alt: number } {
  const m = /^([A-H])(is|es|s)?(-?\d)$/.exec(s);
  if (!m) throw new Error(`Unbekannte Note: ${s}`);
  const [, letter, acc, oct] = m;
  const base = letter === 'B' ? 10 : PC[letter];
  if (base === undefined) throw new Error(`Unbekannte Note: ${s}`);
  const shift = acc === 'is' ? 1 : acc ? -1 : 0;
  return { midi: (Number(oct) + 1) * 12 + base + shift, alt: letter === 'B' ? shift - 1 : shift };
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
    if (name !== 'P') out.push({ ...parseNote(name), start: t, dur, hand });
    t += dur;
  }
  return out;
}

/** Schreibt der Text erniedrigte Töne (B, Es, As, Des …)? Dann im Notenblatt ♭ verwenden. */
const usesFlats = (text: string) => /(?:^|[\s|])(?:b|as|es|[cdfgah]es)\d/i.test(text);

const song = (id: string, title: string, level: Level, bpm: number, melody: string): Song => ({
  flats: usesFlats(melody),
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
  return { id, title, level, bpm, beatsPerBar, twoHands: true, notes, flats: usesFlats(`${right} ${left}`) };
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
  twoHandSong(
    'ode2',
    'Ode an die Freude (beide Hände)',
    'five',
    76,
    4,
    `E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2 |
     E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2`,
    `C3:4 | G3:4 | C3:4 | C3:2 G3:2 |
     C3:4 | G3:4 | C3:4 | G3:2 C3:2`,
  ),
];

// Für Elise, Thema (Takte 1–7, ohne Schlusstakt); linke Hand Takte 1–8
const ELISE_A_R = `E5:0.5 Dis5:0.5 E5:0.5 H4:0.5 D5:0.5 C5:0.5 | A4:1 P:0.5 C4:0.5 E4:0.5 A4:0.5 |
  H4:1 P:0.5 E4:0.5 Gis4:0.5 H4:0.5 | C5:1 P:0.5 E4:0.5 E5:0.5 Dis5:0.5 |
  E5:0.5 Dis5:0.5 E5:0.5 H4:0.5 D5:0.5 C5:0.5 | A4:1 P:0.5 C4:0.5 E4:0.5 A4:0.5 |
  H4:1 P:0.5 E4:0.5 C5:0.5 H4:0.5 |`;
const ELISE_A_L = `P:3 | A2:0.5 E3:0.5 A3:0.5 P:1.5 | E2:0.5 E3:0.5 Gis3:0.5 P:1.5 | A2:0.5 E3:0.5 A3:0.5 P:1.5 |
  P:3 | A2:0.5 E3:0.5 A3:0.5 P:1.5 | E2:0.5 E3:0.5 Gis3:0.5 P:1.5 | A2:0.5 E3:0.5 A3:0.5 P:1.5`;

/** Klassische Stücke, alle gemeinfrei (Komponisten seit über 70 Jahren tot); vereinfachte Fassungen sind eigene. */
const classic = (s: Song, info: string, meter?: string): Song => ({ ...s, classic: true, info, meter });

export const CLASSICS: Song[] = [
  classic(
    // 3/8-Takt, ein Schlag = Achtel. Form A A B A (Rondo-Thema mit Zwischenteil); Auftakt mit Pause aufgefüllt.
    // Verglichen mit der gemeinfreien Mutopia-Ausgabe (nach Breitkopf & Härtel 1888); im Zwischenteil wechseln
    // sich die Hände in der hohen Lage ab (linke Hand bis E5).
    twoHandSong(
      'elise',
      'Für Elise',
      'wide',
      100,
      3,
      `P:2 E5:0.5 Dis5:0.5 | ${ELISE_A_R} A4:2 E5:0.5 Dis5:0.5 |
       ${ELISE_A_R} A4:1 P:0.5 H4:0.5 C5:0.5 D5:0.5 |
       E5:1.5 G4:0.5 F5:0.5 E5:0.5 | D5:1.5 F4:0.5 E5:0.5 D5:0.5 | C5:1.5 E4:0.5 D5:0.5 C5:0.5 |
       H4:1 P:0.5 E4:0.5 E5:0.5 P:0.5 | P:0.5 E5:0.5 E6:0.5 P:1 Dis5:0.5 | E5:0.5 P:1 Dis5:0.5 E5:0.5 Dis5:0.5 |
       ${ELISE_A_R} A4:1 P:2`,
      `P:3 | ${ELISE_A_L} | ${ELISE_A_L} |
       C3:0.5 G3:0.5 C4:0.5 P:1.5 | G2:0.5 G3:0.5 H3:0.5 P:1.5 | A2:0.5 E3:0.5 A3:0.5 P:1.5 |
       E2:0.5 E3:0.5 E4:0.5 P:1 E4:0.5 | E5:0.5 P:1 Dis5:0.5 E5:0.5 P:0.5 | P:0.5 Dis5:0.5 E5:0.5 P:1.5 |
       ${ELISE_A_L.replace(/A2:0\.5 E3:0\.5 A3:0\.5 P:1\.5$/, 'A2:1 P:2')}`,
    ),
    'Ludwig van Beethoven (1810), Rondo-Thema mit erstem Zwischenteil (ohne den Mittelteil in a-Moll)',
    '3/8',
  ),
  ...MUTOPIA.map((d) => ({
    ...classic(twoHandSong(d.id, d.title, 'wide', d.bpm, d.beatsPerBar, d.right, d.left), d.info, d.meter),
    key: d.key,
  })),
  classic(
    // Bass-Folge D A h fis G D G A, zuerst Halbe in der Oberstimme, dann die bekannte Viertel-Melodie
    twoHandSong(
      'kanon',
      'Kanon in D (vereinfacht)',
      'wide',
      66,
      4,
      `Fis5:2 E5:2 | D5:2 Cis5:2 | H4:2 A4:2 | H4:2 Cis5:2 |
       D4 Fis4 A4 G4 | Fis4 D4 Fis4 E4 | D4 H3 D4 A4 | G4 H4 A4 G4 |
       Fis5:2 E5:2 | D5:2 Cis5:2 | H4:2 A4:2 | H4:2 Cis5:2 | D5:4`,
      `D3:2 A2:2 | H2:2 Fis2:2 | G2:2 D2:2 | G2:2 A2:2 |
       D3:2 A2:2 | H2:2 Fis2:2 | G2:2 D2:2 | G2:2 A2:2 |
       D3:2 A2:2 | H2:2 Fis2:2 | G2:2 D2:2 | G2:2 A2:2 | D3:4`,
    ),
    'Johann Pachelbel (um 1690), eigene vereinfachte Fassung',
  ),
  classic(
    // Akkordfolge g c F B Es c D g: erst Viertel, dann gebrochene Akkorde in Achteln
    twoHandSong(
      'passacaglia',
      'Passacaglia (vereinfacht)',
      'wide',
      72,
      4,
      `G4 B4 D5 B4 | G4 C5 Es5 C5 | A4 C5 F5 C5 | B4 D5 F5 D5 |
       G4 B4 Es5 B4 | G4 C5 Es5 C5 | Fis4 A4 D5 A4 | G4 B4 D5:2 |
       G4:0.5 B4:0.5 D5:0.5 B4:0.5 G4:0.5 B4:0.5 D5:0.5 B4:0.5 | G4:0.5 C5:0.5 Es5:0.5 C5:0.5 G4:0.5 C5:0.5 Es5:0.5 C5:0.5 |
       A4:0.5 C5:0.5 F5:0.5 C5:0.5 A4:0.5 C5:0.5 F5:0.5 C5:0.5 | B4:0.5 D5:0.5 F5:0.5 D5:0.5 B4:0.5 D5:0.5 F5:0.5 D5:0.5 |
       G4:0.5 B4:0.5 Es5:0.5 B4:0.5 G4:0.5 B4:0.5 Es5:0.5 B4:0.5 | G4:0.5 C5:0.5 Es5:0.5 C5:0.5 G4:0.5 C5:0.5 Es5:0.5 C5:0.5 |
       Fis4:0.5 A4:0.5 D5:0.5 A4:0.5 Fis4:0.5 A4:0.5 D5:0.5 A4:0.5 | G4:0.5 B4:0.5 D5:0.5 B4:0.5 G4:2`,
      `G3:4 | C3:4 | F3:4 | B2:4 | Es3:4 | C3:4 | D3:4 | G2:4 |
       G2:2 D3:2 | C3:2 G3:2 | F2:2 C3:2 | B2:2 F3:2 | Es2:2 B2:2 | C3:2 G3:2 | D3:2 A3:2 | G2:4`,
    ),
    'Nach Georg Friedrich Händel (Suite g-Moll HWV 432, 1720), eigene vereinfachte Fassung',
  ),
  classic(
    // linke Hand vereinfacht: Basston und ein Ton statt Akkord
    twoHandSong(
      'gymnopedie',
      'Gymnopédie Nr. 1 (Anfang)',
      'wide',
      72,
      3,
      `P:3 | P:3 | P:3 | P:3 |
       P:1 Fis5 A5 | G5 Fis5 Cis5 | H4 Cis5 D5 | A4:3 | Fis4:12 |
       P:1 Fis5 A5 | G5 Fis5 Cis5 | H4 Cis5 D5 | A4:3`,
      `G2 H3:2 | D2 A3:2 | G2 H3:2 | D2 A3:2 |
       G2 H3:2 | D2 A3:2 | G2 H3:2 | D2 A3:2 | G2 H3:2 | D2 A3:2 | G2 H3:2 | D2 A3:2 |
       G2 H3:2 | D2 A3:2 | G2 H3:2 | D2 A3:2`,
    ),
    'Erik Satie (1888), Takte 1–16, Begleitung vereinfacht (ein Ton statt Akkord)',
  ),
];

/** Index des passenden Tons: genau gleich, bei Akkorden auch gleicher Tonname in anderer Oktave; sonst −1. */
function chordMatch(midis: number[], midi: number, chord: boolean): number {
  const exact = midis.indexOf(midi);
  if (exact >= 0 || !chord) return exact;
  return midis.findIndex((m) => m % 12 === midi % 12);
}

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
  private covered = new Set<number>(); // Töne des letzten Akkords, die mit erledigt wurden
  readonly missAt: number[] = []; // Liedposition (Schläge) jedes Fehlgriffs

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
    const hit = chordMatch([...st.open].map((i) => this.notes[i].midi), midi, st.open.size > 1);
    if (hit < 0) {
      // zweiter Ton eines eben (über einen Ton) erledigten Akkords: nicht als Fehler zählen
      if (this.covered.has(midi)) {
        this.covered.delete(midi);
        return 'ignored';
      }
      this.misses++;
      this.missAt.push(st.start);
      return 'miss';
    }
    // Akkord (gleichzeitige Töne): ein erkannter Ton erledigt den ganzen Schritt – das Mikrofon erkennt keine Akkorde
    this.covered = new Set();
    const idx = [...st.open];
    for (const i of idx) {
      this.hits++;
      this.played.add(i);
      if (i !== idx[hit]) this.covered.add(this.notes[i].midi);
    }
    st.open.clear();
    this.pos = Math.max(this.pos, st.start); // früh gespielt: Position springt zum Ton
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
  private group: number[][] = []; // je Pflichtton: alle gleichzeitig beginnenden Pflichttöne
  private covered = new Set<number>(); // mit einem anderen Akkordton erledigt
  readonly wrongAt: number[] = []; // Liedposition (Schläge) jedes Fehlgriffs

  constructor(
    notes: (SongNote & { required?: boolean })[],
    readonly leadIn = 4,
    readonly timing: Timing = DEFAULT_TIMING,
  ) {
    this.notes = notes.map((n) => ({ ...n, required: n.required ?? true }));
    this.pos = -leadIn;
    this.required = this.notes.flatMap((n, i) => (n.required ? [i] : []));
    this.end = Math.max(0, ...this.notes.map((n) => n.start + n.dur));
    for (const i of this.required) {
      this.group[i] = this.required.filter((j) => Math.abs(this.notes[j].start - this.notes[i].start) < 1e-6);
    }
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
    const near = (i: number) => Math.abs(at - this.notes[i].start) <= win;
    const pick = (ok: (i: number) => boolean) => {
      let best = -1;
      for (const i of this.required) {
        if (this.results.has(i) || !near(i) || !ok(i)) continue;
        if (best < 0 || Math.abs(at - this.notes[i].start) < Math.abs(at - this.notes[best].start)) best = i;
      }
      return best;
    };
    let best = pick((i) => this.notes[i].midi === midi);
    // Akkord: gleicher Tonname in anderer Oktave genügt (bei mehreren Tönen erkennt das Mikrofon oft den tiefsten)
    if (best < 0) best = pick((i) => this.group[i].length > 1 && this.notes[i].midi % 12 === midi % 12);
    if (best < 0) {
      // zweiter Ton eines schon (über einen Ton) gewerteten Akkords: kein Fehler
      if (this.required.some((i) => this.covered.has(i) && this.notes[i].midi === midi && near(i))) return { result: 'ignored' };
      this.wrong++;
      this.wrongAt.push(at);
      return { result: 'miss' };
    }
    const errMs = Math.round(this.msFromBeats(at - this.notes[best].start));
    const a = Math.abs(errMs);
    const grade: Grade = a <= this.timing.perfectMs ? 'perfect' : a <= this.timing.goodMs ? 'good' : errMs < 0 ? 'early' : 'late';
    // ein Ton erledigt alle gleichzeitigen Töne (keine Akkorderkennung)
    for (const i of this.group[best]) {
      if (this.results.has(i)) continue;
      this.results.set(i, { grade, errMs });
      if (i !== best) this.covered.add(i);
    }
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

// ---------- Abschnitte (Takte) ----------

/** Anzahl Takte des Lieds */
export const barCount = (s: Song) => Math.max(1, Math.ceil(Math.max(0, ...s.notes.map((n) => n.start + n.dur)) / s.beatsPerBar - 1e-6));

/** Ausschnitt der Takte from…to (ab 1, einschließlich) als eigenes Lied; Töne, die vorher beginnen, entfallen. */
export function sliceSong(s: Song, from: number, to: number): Song {
  const total = barCount(s);
  const f = Math.max(1, Math.min(total, Math.round(from)));
  const t = Math.max(f, Math.min(total, Math.round(to)));
  if (f === 1 && t === total) return s;
  const a = (f - 1) * s.beatsPerBar;
  const b = t * s.beatsPerBar;
  const notes = s.notes
    .filter((n) => n.start >= a - 1e-6 && n.start < b - 1e-6)
    .map((n) => ({ ...n, start: n.start - a, dur: Math.min(n.dur, b - n.start) }));
  return { ...s, id: `${s.id}@${f}-${t}`, notes };
}

// ---------- Blattspiel: zufällige kurze Stücke ----------

export type SightKind = 'five' | 'octave' | 'wide' | 'both';
export const SIGHT_KINDS: Record<SightKind, string> = {
  five: 'Blattspiel: Fünf-Finger-Lage',
  octave: 'Blattspiel: Oktave',
  wide: 'Blattspiel: Klangraum 2',
  both: 'Blattspiel: beide Hände',
};

const RHYTHMS: Record<'easy' | 'mid' | 'hard', number[][]> = {
  easy: [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [2, 2], [1, 1, 1, 1]],
  mid: [[1, 0.5, 0.5, 1, 1], [0.5, 0.5, 1, 2], [1, 1, 0.5, 0.5, 1], [3, 1]],
  hard: [[1.5, 0.5, 1, 1], [1, 1, 1.5, 0.5], [0.5, 0.5, 0.5, 0.5, 2]],
};

/** Zufälliges achttaktiges Stück im 4/4-Takt aus Stammtönen: meist Schritte, Schluss auf C. */
export function sightSong(kind: SightKind, rnd: () => number = Math.random): Song {
  const level: Level = kind === 'both' ? 'octave' : kind;
  const [lo, hi] = { five: [60, 67], octave: [60, 72], wide: [60, 77] }[level];
  const pool: number[] = [];
  for (let m = lo; m <= hi; m++) if ([0, 2, 4, 5, 7, 9, 11].includes(m % 12)) pool.push(m);
  const rhythms = [...RHYTHMS.easy, ...(level !== 'five' ? RHYTHMS.mid : []), ...(level === 'wide' ? RHYTHMS.hard : [])];
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const BARS = 8;
  const notes: SongNote[] = [];
  let i = pool.indexOf(pick([60, 64, 67]));
  let t = 0;
  for (let bar = 0; bar < BARS - 1; bar++) {
    for (const dur of pick(rhythms)) {
      notes.push({ midi: pool[i], start: t, dur, hand: 'right', alt: 0 });
      t += dur;
      const r = rnd();
      let step = r < 0.1 ? 0 : r < 0.4 ? 1 : r < 0.7 ? -1 : r < 0.85 ? 2 : -2;
      if (i + step < 0 || i + step >= pool.length) step = -step;
      i = Math.max(0, Math.min(pool.length - 1, i + step));
    }
  }
  // Schluss: ganzes C (das nähere)
  const end = pool.includes(72) && pool[i] >= 67 ? 72 : 60;
  notes.push({ midi: end, start: t, dur: 4, hand: 'right', alt: 0 });
  if (kind === 'both') {
    for (let bar = 0; bar < BARS; bar++) {
      const edge = bar === 0 || bar === BARS - 1;
      if (edge || rnd() < 0.5) notes.push({ midi: edge ? 48 : pick([48, 53, 55]), start: bar * 4, dur: 4, hand: 'left', alt: 0 });
      else for (const k of [0, 2]) notes.push({ midi: pick([48, 52, 53, 55]), start: bar * 4 + k, dur: 2, hand: 'left', alt: 0 });
    }
  }
  notes.sort((a, b) => a.start - b.start || (a.hand === b.hand ? 0 : a.hand === 'left' ? -1 : 1));
  return {
    id: `sight:${kind}`,
    title: SIGHT_KINDS[kind],
    level,
    bpm: 70,
    beatsPerBar: 4,
    twoHands: kind === 'both',
    notes,
    info: 'Zufällig erzeugt – „Neu“ würfelt ein neues Stück.',
  };
}

// ---------- Fehlerstellen ----------

/** Fehler je Takt (Index 0 = Takt 1): Fehlgriffe und verpasste Töne zählen 1, zu früh/zu spät 0,5. */
export function barErrors(ses: SongSession | FlowSession, beatsPerBar: number): number[] {
  const end = Math.max(0, ...ses.notes.map((n) => n.start + n.dur));
  const bars = Math.max(1, Math.ceil(end / beatsPerBar - 1e-6));
  const out = new Array<number>(bars).fill(0);
  const add = (beat: number, w: number) => (out[Math.max(0, Math.min(bars - 1, Math.floor(beat / beatsPerBar + 1e-6)))] += w);
  if (ses instanceof FlowSession) {
    for (const [i, r] of ses.results) {
      if (r.grade === 'missed') add(ses.notes[i].start, 1);
      else if (r.grade === 'early' || r.grade === 'late') add(ses.notes[i].start, 0.5);
    }
    ses.wrongAt.forEach((b) => add(b, 1));
  } else ses.missAt.forEach((b) => add(b, 1));
  return out;
}

/** Schwierigste Stelle: der Takt mit den meisten Fehlern samt fehlerhaften Nachbartakten (höchstens maxLen Takte). */
export function worstRange(errs: number[], maxLen = 4, minErr = 1): { from: number; to: number; errors: number } | null {
  let worst = -1;
  errs.forEach((e, i) => {
    if (e >= minErr && (worst < 0 || e > errs[worst])) worst = i;
  });
  if (worst < 0) return null;
  let a = worst;
  let b = worst;
  while (b - a + 1 < maxLen) {
    const left = a > 0 && errs[a - 1] >= 0.5 ? errs[a - 1] : 0;
    const right = b < errs.length - 1 && errs[b + 1] >= 0.5 ? errs[b + 1] : 0;
    if (!left && !right) break;
    if (left >= right) a--;
    else b++;
  }
  return { from: a + 1, to: b + 1, errors: errs.slice(a, b + 1).reduce((x, y) => x + y, 0) };
}

/** Gemerkte Fehlerstellen fortschreiben: Altes verblasst zur Hälfte, der neue Durchgang kommt dazu. */
export const blendErrors = (old: number[] | undefined, cur: number[]) =>
  cur.map((e, i) => Math.round(((old?.[i] ?? 0) * 0.5 + e) * 100) / 100);

// ---------- Fingersätze ----------

const stepIndex = (n: SongNote) => {
  const m = n.midi - (n.alt ?? 0); // Stammton der Schreibweise
  const pc = ((m % 12) + 12) % 12;
  return Math.floor(m / 12) * 7 + [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][pc];
};

/**
 * Fingersatz ergänzen, wo er eindeutig ist: Bleibt eine Hand im ganzen Stück in einer Fünf-Finger-Lage
 * (Umfang höchstens eine Quinte), bekommt jede Stufe ihren Finger. Vorhandene Fingersätze bleiben.
 */
export function autoFinger<T extends SongNote>(notes: T[]): T[] {
  let out = notes;
  for (const hand of ['right', 'left'] as Hand[]) {
    const mine = out.filter((n) => n.hand === hand);
    if (!mine.length || mine.some((n) => n.finger)) continue;
    const steps = mine.map(stepIndex);
    const lo = Math.min(...steps);
    if (Math.max(...steps) - lo > 4) continue;
    out = out.map((n) => (n.hand !== hand ? n : { ...n, finger: hand === 'right' ? stepIndex(n) - lo + 1 : 5 - (stepIndex(n) - lo) }));
  }
  return out;
}
