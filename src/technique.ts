// Technik-Übungen als erzeugte Stücke: Tonleitern, Akkordbrechungen, Skalen zum Improvisieren
// und Fingerübungen nach Charles-Louis Hanon („Der Klaviervirtuose“, 1873, gemeinfrei).
import type { Song, SongNote } from './songs';

const WHITE = [0, 2, 4, 5, 7, 9, 11];
const LETTER_PC = WHITE; // C D E F G A H
const MAJOR = [2, 2, 1, 2, 2, 2, 1];
const HARM_MINOR = [2, 1, 2, 2, 1, 3, 1];

interface Pitch {
  midi: number;
  alt: number;
}

/** Tonleiter ab `root` (MIDI) mit Stammton-Buchstabe `letter` (0 = C … 6 = H): jede Stufe der nächste Buchstabe. */
function ladder(root: number, letter: number, steps: number[]): Pitch[] {
  const out: Pitch[] = [];
  let midi = root;
  for (let i = 0; i <= steps.length; i++) {
    const l = (letter + i) % 7;
    const pc = ((midi % 12) + 12) % 12;
    let alt = pc - LETTER_PC[l];
    if (alt > 6) alt -= 12;
    if (alt < -6) alt += 12;
    out.push({ midi, alt });
    midi += steps[i] ?? 0;
  }
  return out;
}

const upDown = <T>(xs: T[]) => [...xs, ...xs.slice(0, -1).reverse()];

/** Töne einer Hand: gleich lange Töne, der letzte füllt die Takte auf. */
function line(pitches: Pitch[], fingers: number[] | null, hand: 'right' | 'left', dur: number, beatsPerBar: number): SongNote[] {
  const used = (pitches.length - 1) * dur;
  const total = Math.ceil((used + dur) / beatsPerBar - 1e-6) * beatsPerBar;
  return pitches.map((p, i) => ({
    midi: p.midi,
    alt: p.alt,
    start: i * dur,
    dur: i === pitches.length - 1 ? total - used : dur,
    hand,
    ...(fingers ? { finger: fingers[i] } : {}),
  }));
}

const both = (r: SongNote[], l: SongNote[]) =>
  [...r, ...l].sort((a, b) => a.start - b.start || (a.hand === b.hand ? 0 : a.hand === 'left' ? -1 : 1));

function tech(id: string, title: string, bpm: number, notes: SongNote[], extra: Partial<Song> = {}): Song {
  return { id, title, level: 'wide', bpm, beatsPerBar: 4, twoHands: true, notes, classic: true, keepStaves: true, ...extra };
}

// ---------- Tonleitern (eine Oktave auf und ab, Standardfingersatz) ----------

const R_STD = [1, 2, 3, 1, 2, 3, 4, 5];
const L_STD = [5, 4, 3, 2, 1, 3, 2, 1];
interface ScaleDef {
  id: string;
  title: string;
  key: string;
  root: number; // rechte Hand, linke eine Oktave tiefer
  letter: number;
  minor?: boolean;
  r?: number[];
  l?: number[];
}
const SCALE_DEFS: ScaleDef[] = [
  { id: 'c', title: 'C-Dur', key: 'C', root: 60, letter: 0 },
  { id: 'g', title: 'G-Dur', key: 'G', root: 67, letter: 4 },
  { id: 'd', title: 'D-Dur', key: 'D', root: 62, letter: 1 },
  { id: 'a', title: 'A-Dur', key: 'A', root: 69, letter: 5 },
  { id: 'e', title: 'E-Dur', key: 'E', root: 64, letter: 2 },
  { id: 'f', title: 'F-Dur', key: 'F', root: 65, letter: 3, r: [1, 2, 3, 4, 1, 2, 3, 4] },
  { id: 'b', title: 'B-Dur', key: 'Bb', root: 70, letter: 6, r: [2, 1, 2, 3, 1, 2, 3, 4], l: [3, 2, 1, 4, 3, 2, 1, 3] },
  { id: 'am', title: 'a-Moll (harmonisch)', key: 'Am', root: 69, letter: 5, minor: true },
  { id: 'em', title: 'e-Moll (harmonisch)', key: 'Em', root: 64, letter: 2, minor: true },
  { id: 'dm', title: 'd-Moll (harmonisch)', key: 'Dm', root: 62, letter: 1, minor: true },
];

export const SCALES: Song[] = SCALE_DEFS.map((d) => {
  const p = ladder(d.root, d.letter, d.minor ? HARM_MINOR : MAJOR);
  const low = p.map((x) => ({ ...x, midi: x.midi - 12 }));
  return tech(
    `scale:${d.id}`,
    `Tonleiter ${d.title}`,
    70,
    both(line(upDown(p), upDown(d.r ?? R_STD), 'right', 0.5, 4), line(upDown(low), upDown(d.l ?? L_STD), 'left', 0.5, 4)),
    { key: d.key, flats: d.key === 'F' || d.key === 'Bb' || d.key === 'Dm', info: 'Eine Oktave auf und ab, mit Standardfingersatz. Erst jede Hand einzeln.' },
  );
});

// ---------- Akkordbrechungen (Dreiklang über eine Oktave) ----------

interface ArpDef {
  id: string;
  title: string;
  key: string;
  root: number;
  letter: number;
  minor?: boolean;
  l?: number[];
}
const ARP_DEFS: ArpDef[] = [
  { id: 'c', title: 'C-Dur', key: 'C', root: 60, letter: 0 },
  { id: 'g', title: 'G-Dur', key: 'G', root: 67, letter: 4 },
  { id: 'f', title: 'F-Dur', key: 'F', root: 65, letter: 3 },
  { id: 'd', title: 'D-Dur', key: 'D', root: 62, letter: 1, l: [5, 3, 2, 1] },
  { id: 'a', title: 'A-Dur', key: 'A', root: 69, letter: 5, l: [5, 3, 2, 1] },
  { id: 'e', title: 'E-Dur', key: 'E', root: 64, letter: 2, l: [5, 3, 2, 1] },
  { id: 'am', title: 'a-Moll', key: 'Am', root: 69, letter: 5, minor: true },
  { id: 'dm', title: 'd-Moll', key: 'Dm', root: 62, letter: 1, minor: true },
  { id: 'em', title: 'e-Moll', key: 'Em', root: 64, letter: 2, minor: true },
];

export const ARPEGGIOS: Song[] = ARP_DEFS.map((d) => {
  const sc = ladder(d.root, d.letter, d.minor ? [2, 1, 2, 2, 1, 2, 2] : MAJOR);
  const p = [sc[0], sc[2], sc[4], sc[7]];
  const low = p.map((x) => ({ ...x, midi: x.midi - 12 }));
  return tech(
    `arp:${d.id}`,
    `Akkordbrechung ${d.title}`,
    70,
    both(line(upDown(p), upDown([1, 2, 3, 5]), 'right', 1, 4), line(upDown(low), upDown(d.l ?? [5, 4, 2, 1]), 'left', 1, 4)),
    { key: d.key, flats: d.key === 'F' || d.key === 'Dm', info: 'Dreiklang gebrochen über eine Oktave, auf und ab.' },
  );
});

// ---------- Skalen zum Improvisieren (ohne festen Fingersatz) ----------

const P = (midi: number, alt = 0): Pitch => ({ midi, alt });
const IMPROV_DEFS: { id: string; title: string; notes: Pitch[]; info: string }[] = [
  { id: 'cpent', title: 'C-Dur-Pentatonik', notes: [P(60), P(62), P(64), P(67), P(69), P(72)], info: 'Fünf Töne, die immer zusammenpassen – gut zum freien Spielen über C-Dur.' },
  { id: 'apent', title: 'a-Moll-Pentatonik', notes: [P(57), P(60), P(62), P(64), P(67), P(69)], info: 'Dieselben Töne wie C-Dur-Pentatonik, aber von A aus – klingt nach Moll.' },
  { id: 'ablues', title: 'Blues-Tonleiter in A', notes: [P(57), P(60), P(62), P(63, -1), P(64), P(67), P(69)], info: 'a-Moll-Pentatonik plus Es (die „Blue Note“).' },
  { id: 'cblues', title: 'Blues-Tonleiter in C', notes: [P(60), P(63, -1), P(65), P(66, 1), P(67), P(70, -1), P(72)], info: 'Für Blues in C: C, Es, F, Fis, G, B.' },
];

export const IMPROV: Song[] = IMPROV_DEFS.map((d) =>
  tech(
    `improv:${d.id}`,
    d.title,
    70,
    both(
      line(upDown(d.notes), null, 'right', 0.5, 4),
      line(upDown(d.notes.map((x) => ({ ...x, midi: x.midi - 12 }))), null, 'left', 0.5, 4),
    ),
    { flats: d.notes.some((x) => x.alt < 0), info: `${d.info} Auf und ab; danach frei mit diesen Tönen improvisieren.` },
  ),
);

// ---------- Hanon: Der Klaviervirtuose, Teil 1 ----------
// Jede Übung ist eine Figur aus acht Sechzehnteln, die 14 Takte lang stufenweise aufsteigt (ab C) und dann mit der
// gespiegelten Figur wieder absteigt; beide Hände spielen im Oktavabstand. Figuren (Stufen relativ zum Taktanfang)
// und Fingersätze nach Hanon.

interface HanonDef {
  nr: number;
  asc: number[];
  desc: number[];
  descBars: number;
  ra: number[]; // rechte Hand aufwärts
  rd: number[]; // rechte Hand abwärts
  la: number[];
  ld: number[];
}

const HANON_DEFS: HanonDef[] = [
  { nr: 1, asc: [0, 2, 3, 4, 5, 4, 3, 2], desc: [0, -2, -3, -4, -5, -4, -3, -2], descBars: 15, ra: [1, 2, 3, 4, 5, 4, 3, 2], rd: [5, 4, 3, 2, 1, 2, 3, 4], la: [5, 4, 3, 2, 1, 2, 3, 4], ld: [1, 2, 3, 4, 5, 4, 3, 2] },
  { nr: 2, asc: [0, 2, 5, 4, 3, 4, 3, 2], desc: [0, -3, -5, -4, -3, -4, -3, -2], descBars: 14, ra: [1, 2, 5, 4, 3, 4, 3, 2], rd: [5, 2, 1, 2, 3, 2, 3, 4], la: [5, 3, 1, 2, 3, 2, 3, 4], ld: [1, 3, 5, 4, 3, 4, 3, 2] },
  { nr: 3, asc: [0, 2, 5, 4, 3, 2, 3, 4], desc: [0, -3, -5, -4, -3, -2, -3, -4], descBars: 14, ra: [1, 2, 5, 4, 3, 2, 3, 4], rd: [5, 2, 1, 2, 3, 4, 3, 2], la: [5, 3, 1, 2, 3, 4, 3, 2], ld: [1, 3, 5, 4, 3, 2, 3, 4] },
  { nr: 4, asc: [0, 1, 0, 2, 5, 4, 3, 2], desc: [0, -1, 0, -3, -5, -4, -3, -2], descBars: 14, ra: [1, 2, 1, 2, 5, 4, 3, 2], rd: [5, 4, 5, 2, 1, 2, 3, 4], la: [5, 4, 5, 3, 1, 2, 3, 4], ld: [1, 2, 1, 3, 5, 4, 3, 2] },
  { nr: 7, asc: [0, 2, 1, 3, 2, 4, 3, 2], desc: [0, -2, -1, -3, -2, -4, -3, -2], descBars: 14, ra: [1, 3, 2, 4, 3, 5, 4, 3], rd: [5, 3, 4, 2, 3, 1, 3, 4], la: [5, 3, 4, 2, 3, 1, 3, 4], ld: [1, 3, 2, 4, 3, 5, 4, 3] },
  { nr: 8, asc: [0, 2, 4, 5, 3, 4, 2, 3], desc: [0, -2, -4, -5, -3, -4, -2, -3], descBars: 14, ra: [1, 2, 4, 5, 3, 4, 2, 3], rd: [5, 4, 2, 1, 3, 2, 4, 3], la: [5, 4, 2, 1, 3, 2, 4, 3], ld: [1, 2, 4, 5, 3, 4, 2, 3] },
  { nr: 11, asc: [0, 2, 5, 4, 5, 4, 3, 4], desc: [0, -3, -5, -4, -5, -4, -3, -4], descBars: 14, ra: [1, 2, 5, 4, 5, 4, 3, 4], rd: [5, 2, 1, 2, 1, 2, 3, 2], la: [5, 3, 1, 2, 1, 2, 3, 2], ld: [1, 3, 5, 4, 5, 4, 3, 4] },
  { nr: 14, asc: [0, 1, 3, 2, 3, 2, 4, 3], desc: [0, -1, -3, -2, -3, -2, -4, -3], descBars: 14, ra: [1, 2, 4, 3, 4, 3, 5, 4], rd: [5, 4, 2, 3, 2, 3, 1, 3], la: [5, 4, 2, 3, 2, 3, 1, 3], ld: [1, 2, 4, 3, 4, 3, 5, 4] },
  { nr: 16, asc: [0, 2, 1, 2, 5, 4, 3, 4], desc: [0, -3, -2, -3, -5, -4, -3, -4], descBars: 14, ra: [1, 3, 2, 3, 5, 4, 3, 4], rd: [5, 2, 3, 2, 1, 2, 3, 2], la: [5, 3, 4, 3, 1, 2, 3, 2], ld: [1, 3, 2, 3, 5, 4, 3, 4] },
];

const stepMidi = (base: number, step: number) => base + 12 * Math.floor(step / 7) + WHITE[((step % 7) + 7) % 7];

/**
 * Hanon-Übung, Sechzehntel im 2/4-Takt, Hände im Oktavabstand.
 * octaves = 2, lowC = 36: Originalgestalt (links ab C2, rechts ab C3, 14 Takte aufwärts).
 * octaves = 1, lowC = 48: gekürzt auf eine Oktave (links ab C3, rechts ab C4) – bleibt auf der Bildschirm-Klaviatur
 * und im gut lesbaren Bereich.
 */
export function hanon(d: HanonDef, octaves: 1 | 2 = 1, lowC = 48): Song {
  const ascBars = 7 * octaves;
  const descStart = ascBars + 4; // höchster Ton des Aufstiegs
  const descBars = d.descBars - 7 * (2 - octaves);
  const steps: { step: number; r: number; l: number }[] = [];
  for (let bar = 0; bar < ascBars; bar++) d.asc.forEach((s, k) => steps.push({ step: bar + s, r: d.ra[k], l: d.la[k] }));
  for (let bar = 0; bar < descBars; bar++) d.desc.forEach((s, k) => steps.push({ step: descStart - bar + s, r: d.rd[k], l: d.ld[k] }));
  const notes: SongNote[] = [];
  steps.forEach((s, i) => {
    notes.push({ midi: stepMidi(lowC, s.step), alt: 0, start: i * 0.25, dur: 0.25, hand: 'left', finger: s.l });
    notes.push({ midi: stepMidi(lowC + 12, s.step), alt: 0, start: i * 0.25, dur: 0.25, hand: 'right', finger: s.r });
  });
  const end = steps.length * 0.25;
  notes.push({ midi: lowC, alt: 0, start: end, dur: 2, hand: 'left', finger: 5 });
  notes.push({ midi: lowC + 12, alt: 0, start: end, dur: 2, hand: 'right', finger: 1 });
  return tech(`hanon:${d.nr}`, `Hanon Nr. ${d.nr}`, 40, notes, {
    beatsPerBar: 2,
    meter: '2/4',
    info: 'Ch.-L. Hanon, Der Klaviervirtuose (1873), hier über eine Oktave (Original: zwei). Langsam, gleichmäßig, Finger gut heben; erst jede Hand einzeln.',
  });
}

export const HANON_FIGURES = HANON_DEFS;
export const HANON: Song[] = HANON_DEFS.map((d) => hanon(d));

export const TECHNIQUE_GROUPS: { label: string; songs: Song[] }[] = [
  { label: 'Tonleitern', songs: SCALES },
  { label: 'Akkordbrechungen', songs: ARPEGGIOS },
  { label: 'Fingerübungen (Hanon)', songs: HANON },
  { label: 'Skalen zum Improvisieren', songs: IMPROV },
];
