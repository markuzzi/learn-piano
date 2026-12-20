// Umrechnung eines Lieds (Töne mit Beginn/Dauer in Schlägen) in Takte mit Notenwerten für die Notenblatt-Ansicht.
// Rein rechnerisch und testbar; das Zeichnen übernimmt ui/sheet.ts.
import type { Hand, SongNote } from './songs';

export interface Meter {
  num: number; // Schläge laut Taktangabe (z. B. 3 bei 3/8)
  den: number; // Notenwert der Taktangabe (z. B. 8)
  beatQ: number; // Länge eines Lied-Schlags in Vierteln
}

/** Taktangabe des Lieds: meter "3/8" o. ä., sonst beatsPerBar/4. */
export function meterOf(song: { beatsPerBar: number; meter?: string }): Meter {
  const m = /^(\d+)\/(\d+)$/.exec(song.meter ?? '');
  const num = m ? Number(m[1]) : song.beatsPerBar;
  const den = m ? Number(m[2]) : 4;
  return { num, den, beatQ: (num * 4) / den / song.beatsPerBar };
}

// Notenwerte in Vierteln, vom größten zum kleinsten
const VALUES: [number, string, number][] = [
  [4, 'w', 0],
  [3, 'h', 1],
  [2, 'h', 0],
  [1.5, 'q', 1],
  [1, 'q', 0],
  [0.75, '8', 1],
  [0.5, '8', 0],
  [0.375, '16', 1],
  [0.25, '16', 0],
  [0.125, '32', 0],
];
const EPS = 1e-6;

/** Länge in Vierteln in Notenwerte zerlegen (größte zuerst), z. B. 2.5 → h + 8. */
export function splitDuration(q: number): { dur: string; dots: number; q: number }[] {
  const out: { dur: string; dots: number; q: number }[] = [];
  let rest = q;
  while (rest > 0.125 - EPS) {
    const v = VALUES.find(([len]) => len <= rest + EPS)!;
    out.push({ dur: v[1], dots: v[2], q: v[0] });
    rest -= v[0];
  }
  return out;
}

export interface SheetItem {
  midi: number | null; // null = Pause
  alt?: number; // Schreibweise (+1 ♯, −1 ♭), falls bekannt
  dur: string; // VexFlow-Dauer ohne Punkt: w h q 8 16 32
  dots: number;
  startQ: number; // Beginn im Takt (Viertel)
  index: number; // Index des Liedtons (−1 bei Pausen)
  tieNext: boolean; // an den folgenden Teil desselben Tons gebunden
}

export interface SheetMeasure {
  startBeat: number; // in Lied-Schlägen
  endBeat: number;
  hands: Record<Hand, SheetItem[]>;
}

/** Takte für beide Hände; jede Hand ist eine einstimmige Linie (gleichzeitige Töne einer Hand: der spätere kürzt). */
export function buildMeasures(notes: SongNote[], song: { beatsPerBar: number; meter?: string }): SheetMeasure[] {
  const m = meterOf(song);
  const barQ = song.beatsPerBar * m.beatQ;
  const endQ = Math.max(0, ...notes.map((n) => (n.start + n.dur) * m.beatQ));
  const bars = Math.max(1, Math.ceil(endQ / barQ - EPS));
  const measures: SheetMeasure[] = [];
  for (let b = 0; b < bars; b++) {
    measures.push({ startBeat: b * song.beatsPerBar, endBeat: (b + 1) * song.beatsPerBar, hands: { right: [], left: [] } });
  }
  for (const hand of ['right', 'left'] as Hand[]) {
    const line = notes
      .map((n, index) => ({ n, index }))
      .filter((x) => x.n.hand === hand)
      .sort((a, b) => a.n.start - b.n.start);
    // Töne als [Beginn, Ende) in Vierteln, Überlappungen abschneiden
    const spans = line.map((x, k) => {
      const s = x.n.start * m.beatQ;
      let e = (x.n.start + x.n.dur) * m.beatQ;
      const next = line[k + 1];
      if (next) e = Math.min(e, next.n.start * m.beatQ);
      return { s, e, midi: x.n.midi, alt: x.n.alt, index: x.index };
    });
    let si = 0;
    for (let b = 0; b < bars; b++) {
      const b0 = b * barQ;
      const b1 = b0 + barQ;
      const items = measures[b].hands[hand];
      let t = b0;
      const rest = (to: number) => {
        for (const p of splitDuration(to - t)) {
          items.push({ midi: null, dur: p.dur, dots: p.dots, startQ: t - b0, index: -1, tieNext: false });
          t += p.q;
        }
        t = to;
      };
      while (si < spans.length && spans[si].s < b1 - EPS) {
        const sp = spans[si];
        if (sp.e <= b0 + EPS) {
          si++;
          continue;
        }
        const s = Math.max(sp.s, b0);
        if (s > t + EPS) rest(s);
        const e = Math.min(sp.e, b1);
        const parts = splitDuration(e - s);
        parts.forEach((p, k) => {
          const last = k === parts.length - 1;
          items.push({ midi: sp.midi, alt: sp.alt, dur: p.dur, dots: p.dots, startQ: t - b0, index: sp.index, tieNext: !last || sp.e > b1 + EPS });
          t += p.q;
        });
        t = e;
        if (sp.e > b1 + EPS) break; // Ton geht in den nächsten Takt weiter
        si++;
      }
      if (b1 > t + EPS) rest(b1);
    }
  }
  return measures;
}
