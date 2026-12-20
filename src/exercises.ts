// Übungsarten im Notenlesen (rein rechnerisch, testbar): Problemnoten, Vorzeichen, Intervalle, Gehör, Tempo-Challenge.
import { type Clef, type Level, type Mode, type Task, LEVELS, isWhite, notesFor, octave, pitchClass } from './notes';

export type Exercise = 'read' | 'weak' | 'sprint' | 'acc' | 'interval' | 'ear';

export const EXERCISES: Record<Exercise, string> = {
  read: 'Noten lesen',
  weak: 'Problemnoten',
  sprint: 'Tempo-Challenge',
  acc: 'Vorzeichen ♯ ♭',
  interval: 'Intervalle',
  ear: 'Gehörtraining',
};

/** Aufgabe mit Schreibweise (alt: +1 = ♯, −1 = ♭) und optional zweiter Note (Intervall). */
export interface ExTask extends Task {
  alt?: number;
  next?: number;
}

export const SPRINT_MS = 60000;

// ---------- Problemnoten ----------

export interface NoteStat {
  n: number; // gewertete Aufgaben
  miss: number; // davon nicht beim ersten Versuch richtig
  ms: number; // gleitendes Mittel der Antwortzeit (nur Treffer beim ersten Versuch)
}
export type NoteStats = Record<string, NoteStat>;

export const noteKey = (clef: Clef, midi: number) => `${clef}/${midi}`;

/** Eine abgeschlossene Aufgabe verbuchen. ms = Zeit vom Anzeigen bis zum Treffer. */
export function recordNote(stats: NoteStats, clef: Clef, midi: number, firstTry: boolean, ms: number): NoteStats {
  const k = noteKey(clef, midi);
  const old = stats[k] ?? { n: 0, miss: 0, ms: 0 };
  const t = Math.max(200, Math.min(8000, ms));
  // nur die letzten ~20 Aufgaben zählen, damit sich Fortschritt zeigt
  const keep = old.n >= 20 ? 19 / 20 : 1;
  const s: NoteStat = {
    n: old.n * keep + 1,
    miss: old.miss * keep + (firstTry ? 0 : 1),
    ms: firstTry ? (old.ms ? old.ms * 0.7 + t * 0.3 : t) : old.ms,
  };
  return { ...stats, [k]: s };
}

/** Gewicht einer Note: häufige Fehler und lange Antwortzeiten erhöhen es; Ungeübtes liegt in der Mitte. */
export function noteWeight(s: NoteStat | undefined): number {
  if (!s || s.n < 2) return 2;
  const err = s.miss / s.n;
  const slow = s.ms ? Math.max(0, Math.min(2, (s.ms - 1200) / 1200)) : 0;
  return 0.4 + 5 * err + slow;
}

const clefsOf = (mode: Mode): Clef[] => (mode === 'mixed' ? ['treble', 'bass'] : [mode]);

/** Aufgabe nach Gewicht ziehen (Schwächen häufiger), nie zweimal dieselbe Note. */
export function weakTask(mode: Mode, level: Level, stats: NoteStats, prev?: Task, rnd: () => number = Math.random): ExTask {
  const pool = clefsOf(mode).flatMap((clef) => notesFor(clef, level).map((midi) => ({ clef, midi })));
  const cand = pool.filter((t) => !prev || t.midi !== prev.midi || t.clef !== prev.clef);
  const w = cand.map((t) => noteWeight(stats[noteKey(t.clef, t.midi)]));
  let x = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < cand.length; i++) {
    x -= w[i];
    if (x < 0) return cand[i];
  }
  return cand[cand.length - 1];
}

/** Die k schwächsten geübten Noten (Gewicht über dem Normalwert), stärkste Schwäche zuerst. */
export function weakest(stats: NoteStats, k = 5): { clef: Clef; midi: number; weight: number; stat: NoteStat }[] {
  return Object.entries(stats)
    .filter(([, s]) => s.n >= 2)
    .map(([key, stat]) => {
      const [clef, midi] = key.split('/');
      return { clef: clef as Clef, midi: Number(midi), weight: noteWeight(stat), stat };
    })
    .filter((x) => x.weight > 1)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, k);
}

// ---------- Vorzeichen ----------

const NAT = ['C', '', 'D', '', 'E', 'F', '', 'G', '', 'A', '', 'H'];
const SHARP: Record<number, string> = { 1: 'Cis', 3: 'Dis', 6: 'Fis', 8: 'Gis', 10: 'Ais' };
const FLAT: Record<number, string> = { 1: 'Des', 3: 'Es', 6: 'Ges', 8: 'As', 10: 'B' };
const VEX_NAT = ['c', '', 'd', '', 'e', 'f', '', 'g', '', 'a', '', 'b'];

/** Deutscher Name in der notierten Schreibweise, z. B. (61, −1) -> "Des4", (70, −1) -> "B4", (70, 1) -> "Ais4". */
export function spelledName(midi: number, alt = 0): string {
  const pc = pitchClass(midi);
  if (isWhite(midi)) return NAT[pc] + octave(midi);
  return (alt < 0 ? FLAT : SHARP)[pc] + octave(midi);
}

/** VexFlow-Key und Vorzeichen für die notierte Schreibweise. */
export function vexSpelled(midi: number, alt = 0): { key: string; acc: '#' | 'b' | null } {
  if (isWhite(midi)) return { key: `${VEX_NAT[pitchClass(midi)]}/${octave(midi)}`, acc: null };
  const base = alt < 0 ? midi + 1 : midi - 1; // Stammton, von dem aus erniedrigt/erhöht wird
  return { key: `${VEX_NAT[pitchClass(base)]}${alt < 0 ? 'b' : '#'}/${octave(base)}`, acc: alt < 0 ? 'b' : '#' };
}

/** Aufgabe mit Vorzeichen: etwa zwei Drittel schwarze Tasten (♯ oder ♭), sonst Stammtöne. */
export function accTask(mode: Mode, level: Level, prev?: Task, rnd: () => number = Math.random): ExTask {
  for (;;) {
    const cl = clefsOf(mode);
    const clef = cl[Math.floor(rnd() * cl.length)];
    const [lo, hi] = LEVELS[level].ranges[clef];
    const black = rnd() < 0.67;
    const pool: number[] = [];
    for (let m = lo; m <= hi; m++) if (isWhite(m) !== black) pool.push(m);
    const midi = pool[Math.floor(rnd() * pool.length)];
    if (prev && prev.midi === midi) continue;
    return black ? { clef, midi, alt: rnd() < 0.5 ? 1 : -1 } : { clef, midi };
  }
}

// ---------- Intervalle ----------

const STEP_NAMES = ['Prime', 'Sekunde', 'Terz', 'Quarte', 'Quinte', 'Sexte', 'Septime', 'Oktave'];
const whiteIndex = (midi: number) => octave(midi) * 7 + [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][pitchClass(midi)];

/** Name des Intervalls zwischen zwei Stammtönen, z. B. "Terz aufwärts". */
export function intervalName(a: number, b: number): string {
  const d = whiteIndex(b) - whiteIndex(a);
  const name = STEP_NAMES[Math.abs(d)] ?? `${Math.abs(d) + 1} Töne`;
  return d === 0 ? name : `${name} ${d > 0 ? 'aufwärts' : 'abwärts'}`;
}

/** Zwei verschiedene Stammtöne im Bereich der Stufe, höchstens eine Oktave auseinander. */
export function intervalTask(mode: Mode, level: Level, prev?: Task, rnd: () => number = Math.random): ExTask {
  for (;;) {
    const cl = clefsOf(mode);
    const clef = cl[Math.floor(rnd() * cl.length)];
    const pool = notesFor(clef, level);
    const a = pool[Math.floor(rnd() * pool.length)];
    const b = pool[Math.floor(rnd() * pool.length)];
    if (a === b || Math.abs(whiteIndex(a) - whiteIndex(b)) > 7) continue;
    if (prev && prev.midi === a) continue;
    return { clef, midi: a, next: b };
  }
}

// ---------- Speicher ----------

const KEY = 'learn-piano.notestats.v1';

export function loadNoteStats(): NoteStats {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || '{}');
    return p && typeof p === 'object' ? p : {};
  } catch {
    return {};
  }
}

export function saveNoteStats(s: NoteStats) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignorieren */
  }
}
