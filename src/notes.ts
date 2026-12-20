// Notenlogik: MIDI-Nummern, deutsche Namen, Frequenz <-> Note, Bewertung.
// Konvention: wissenschaftliche Oktavzählung, mittleres C = C4 = MIDI 60, A4 = MIDI 69.

export type Clef = 'treble' | 'bass';
export type Mode = 'treble' | 'bass' | 'mixed';

export const DEFAULT_A4 = 440;
export const A4_MIDI = 69;

/** Deutsche Namen je Halbton ab C. Schwarze Tasten erhöht benannt (Ais statt B, s. germanName). */
const PC_NAMES = ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'Ais', 'H'];
/** VexFlow-Schlüssel (englisch) je Halbton. */
const PC_VEX = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
const WHITE_PCS = new Set([0, 2, 4, 5, 7, 9, 11]);

export const pitchClass = (midi: number) => ((midi % 12) + 12) % 12;
export const octave = (midi: number) => Math.floor(midi / 12) - 1;
export const isWhite = (midi: number) => WHITE_PCS.has(pitchClass(midi));

/** z. B. 60 -> "C4", 71 -> "H4", 70 -> "Ais4/B4" */
export function germanName(midi: number): string {
  const pc = pitchClass(midi);
  const o = octave(midi);
  if (pc === 10) return `Ais${o}/B${o}`; // B ist im Deutschen das erniedrigte H
  return `${PC_NAMES[pc]}${o}`;
}

/** Name ohne Oktave, z. B. "H" */
export const germanPitchName = (midi: number) => (pitchClass(midi) === 10 ? 'Ais/B' : PC_NAMES[pitchClass(midi)]);

/** VexFlow-Key, z. B. "c/4" */
export const vexKey = (midi: number) => `${PC_VEX[pitchClass(midi)]}/${octave(midi)}`;

export function midiToFreq(midi: number, a4 = DEFAULT_A4): number {
  return a4 * Math.pow(2, (midi - A4_MIDI) / 12);
}

/** Kontinuierliche MIDI-Höhe (69.0 = A4 exakt) */
export function freqToMidiFloat(freq: number, a4 = DEFAULT_A4): number {
  return A4_MIDI + 12 * Math.log2(freq / a4);
}

export interface NoteReading {
  midi: number;
  cents: number; // Abweichung von der nächsten Taste, -50..+50
}

export function freqToNote(freq: number, a4 = DEFAULT_A4): NoteReading {
  const m = freqToMidiFloat(freq, a4);
  const midi = Math.round(m);
  return { midi, cents: Math.round((m - midi) * 100) };
}

/**
 * Lernstufen (nur weiße Tasten). Violinschlüssel = rechte Hand, Bassschlüssel = linke Hand.
 * - five:   Fünf-Finger-Lage in C: RH C4–G4, LH C3–G3
 * - octave: eine Oktave: RH C4–C5, LH C3–C4
 * - wide:   Klangraum 2 (Lehrbuch): RH C4–F5, LH G2–C4
 */
export type Level = 'five' | 'octave' | 'wide';

export const LEVELS: Record<Level, { label: string; ranges: Record<Clef, [number, number]> }> = {
  five: { label: 'Fünf-Finger-Lage C', ranges: { treble: [60, 67], bass: [48, 55] } },
  octave: { label: 'Oktave C–C', ranges: { treble: [60, 72], bass: [48, 60] } },
  wide: { label: 'Klangraum 2', ranges: { treble: [60, 77], bass: [43, 60] } },
};

export function notesFor(clef: Clef, level: Level = 'wide', whiteOnly = true): number[] {
  const [lo, hi] = LEVELS[level].ranges[clef];
  const out: number[] = [];
  for (let m = lo; m <= hi; m++) if (!whiteOnly || isWhite(m)) out.push(m);
  return out;
}

/** Fingersatz der Fünf-Finger-Lage in C (RH: C4=1 … G4=5, LH: C3=5 … G3=1), sonst null. */
export function fingerFor(clef: Clef, midi: number): string | null {
  const five = notesFor(clef, 'five');
  const i = five.indexOf(midi);
  if (i < 0) return null;
  return clef === 'treble' ? `RH ${i + 1}` : `LH ${5 - i}`;
}

export interface Task {
  clef: Clef;
  midi: number;
}

/** Zufällige Aufgabe; wiederholt nicht direkt dieselbe Note. */
export function nextTask(mode: Mode, level: Level = 'wide', prev?: Task, rnd: () => number = Math.random): Task {
  for (;;) {
    const clef: Clef = mode === 'mixed' ? (rnd() < 0.5 ? 'treble' : 'bass') : mode;
    const pool = notesFor(clef, level);
    const midi = pool[Math.floor(rnd() * pool.length)];
    if (!prev || prev.midi !== midi) return { clef, midi };
  }
}

export type Verdict = 'correct' | 'wrong-octave' | 'wrong-note' | 'unclear';

export function judge(target: number, played: number | null): Verdict {
  if (played === null) return 'unclear';
  if (played === target) return 'correct';
  if (pitchClass(played) === pitchClass(target)) return 'wrong-octave';
  return 'wrong-note';
}

export const VERDICT_TEXT: Record<Verdict, string> = {
  correct: 'Richtig',
  'wrong-octave': 'Richtiger Ton, falsche Oktave',
  'wrong-note': 'Andere Note',
  unclear: 'Nicht eindeutig erkannt',
};

/** Abstand in Cent zwischen zwei Frequenzen */
export const centsBetween = (f1: number, f2: number) => 1200 * Math.log2(f2 / f1);

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}
