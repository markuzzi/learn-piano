// Lernpfade: feste Reihenfolge aus Lese-Übungen und Liedern mit „als Nächstes dran“.
// Ein Schritt gilt als geschafft, sobald der gespeicherte Rekord bzw. das Lied-Ergebnis das Ziel erreicht.
import type { Level, Mode } from './notes';
import type { Exercise } from './exercises';
import type { HandChoice } from './songs';

export type PathStep =
  | { kind: 'read'; title: string; exercise: Exercise; level: Level; mode: Mode; names: boolean; streak: number }
  | { kind: 'sprint'; title: string; level: Level; mode: Mode; names: boolean; count: number }
  | { kind: 'song'; title: string; song: string; hand: HandChoice; stars: number };

export interface LearnPath {
  id: string;
  title: string;
  info: string;
  steps: PathStep[];
}

export interface PathContext {
  best: Record<string, number>; // Rekorde im Notenlesen (Serien, Tempo-Challenge)
  songBest: Record<string, number>; // Sterne je Lied/Hand
}

const read = (title: string, exercise: Exercise, level: Level, mode: Mode, names: boolean, streak: number): PathStep => ({
  kind: 'read', title, exercise, level, mode, names, streak,
});
const song = (title: string, id: string, hand: HandChoice, stars = 2): PathStep => ({ kind: 'song', title, song: id, hand, stars });
const hands = (title: string, id: string): PathStep[] => [
  song(`${title} – rechte Hand`, id, 'right'),
  song(`${title} – linke Hand`, id, 'left'),
  song(`${title} – beide Hände`, id, 'both'),
];

export const PATHS: LearnPath[] = [
  {
    id: 'lesen',
    title: 'Noten lesen und erste Lieder',
    info: 'Von der Fünf-Finger-Lage bis zum Klangraum 2, erst mit, dann ohne Namenshilfe.',
    steps: [
      read('Violinschlüssel, Fünf-Finger-Lage, mit Namen', 'read', 'five', 'treble', true, 10),
      read('Bassschlüssel, Fünf-Finger-Lage, mit Namen', 'read', 'five', 'bass', true, 10),
      song('Hänschen klein – rechte Hand', 'haenschen', 'right'),
      read('Violinschlüssel, Fünf-Finger-Lage, ohne Namen', 'read', 'five', 'treble', false, 15),
      read('Bassschlüssel, Fünf-Finger-Lage, ohne Namen', 'read', 'five', 'bass', false, 15),
      song('Ode an die Freude – rechte Hand', 'ode', 'right'),
      song('Ode an die Freude – linke Hand', 'ode', 'left'),
      read('Beide Schlüssel gemischt, Fünf-Finger-Lage', 'read', 'five', 'mixed', false, 20),
      { kind: 'sprint', title: 'Tempo-Challenge: 20 Noten in 60 Sekunden', level: 'five', mode: 'mixed', names: false, count: 20 },
      read('Oktave C–C, gemischt', 'read', 'octave', 'mixed', false, 20),
      song('Alle meine Entchen – rechte Hand', 'entchen', 'right'),
      read('Klangraum 2, gemischt', 'read', 'wide', 'mixed', false, 20),
      read('Intervalle in der Oktave', 'interval', 'octave', 'mixed', false, 10),
      read('Vorzeichen ♯ ♭ in der Oktave', 'acc', 'octave', 'mixed', false, 10),
    ],
  },
  {
    id: 'haende',
    title: 'Beide Hände zusammen',
    info: 'Jedes Stück erst rechts, dann links, dann zusammen – am besten mit „Abschnitt üben“.',
    steps: [
      ...hands('Ode an die Freude (zweihändig)', 'ode2'),
      ...hands('Bach: Menuett G-Dur', 'menuett'),
      ...hands('Bach: Musette', 'musette'),
      ...hands('Beethoven: Für Elise', 'elise'),
    ],
  },
  {
    id: 'technik',
    title: 'Technik: Tonleitern und Fingerübungen',
    info: 'Geläufigkeit: Tonleitern, Akkordbrechungen und Hanon, langsam und gleichmäßig.',
    steps: [
      ...hands('Tonleiter C-Dur', 'scale:c'),
      song('Akkordbrechung C-Dur – rechte Hand', 'arp:c', 'right'),
      song('Akkordbrechung C-Dur – linke Hand', 'arp:c', 'left'),
      ...hands('Hanon Nr. 1', 'hanon:1'),
      ...hands('Tonleiter G-Dur', 'scale:g'),
      ...hands('Tonleiter F-Dur', 'scale:f'),
      ...hands('Hanon Nr. 2', 'hanon:2'),
      ...hands('Tonleiter a-Moll', 'scale:am'),
      song('C-Dur-Pentatonik – rechte Hand', 'improv:cpent', 'right'),
      song('Blues-Tonleiter in A – rechte Hand', 'improv:ablues', 'right'),
    ],
  },
];

const readKey = (s: Extract<PathStep, { kind: 'read' }>) =>
  `${s.level}/${s.mode}/${s.names ? 'namen' : 'ohne'}${s.exercise === 'read' ? '' : `/${s.exercise}`}`;
const sprintKey = (s: Extract<PathStep, { kind: 'sprint' }>) => `sprint/${s.level}/${s.mode}/${s.names ? 'namen' : 'ohne'}`;

/** Stand eines Schritts: erreichter Wert und Ziel. */
export function stepState(s: PathStep, ctx: PathContext): { have: number; want: number; done: boolean; text: string } {
  if (s.kind === 'read') {
    const have = ctx.best[readKey(s)] ?? 0;
    return { have, want: s.streak, done: have >= s.streak, text: `Serie ${Math.min(have, s.streak)}/${s.streak}` };
  }
  if (s.kind === 'sprint') {
    const have = ctx.best[sprintKey(s)] ?? 0;
    return { have, want: s.count, done: have >= s.count, text: `${Math.min(have, s.count)}/${s.count} Noten` };
  }
  const have = Math.max(ctx.songBest[`${s.song}/${s.hand}`] ?? 0, ctx.songBest[`${s.song}/${s.hand}/warten`] ?? 0);
  return { have, want: s.stars, done: have >= s.stars, text: `${'★'.repeat(have)}${'☆'.repeat(Math.max(0, s.stars - have))} von ${'★'.repeat(s.stars)}` };
}

/** Index des nächsten offenen Schritts, −1 wenn der Pfad geschafft ist. */
export const nextStep = (p: LearnPath, ctx: PathContext) => p.steps.findIndex((s) => !stepState(s, ctx).done);
