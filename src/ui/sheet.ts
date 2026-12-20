// Notenblatt-Ansicht im Liedmodus: Klaviersystem (Violin- und Bassschlüssel) mit VexFlow.
// Aktuelle Töne werden farbig hervorgehoben, gespielte grün, verpasste rot; ein Balken zeigt die Position.
import { Accidental, Beam, Dot, Formatter, Renderer, Stave, StaveConnector, StaveNote, StaveTie, Voice, type StemmableNote } from 'vexflow/bravura';
import { buildMeasures, meterOf, type SheetItem, type SheetMeasure } from '../notation';
import { octave, pitchClass } from '../notes';
import type { Hand, PlayNote, Song } from '../songs';

const SCALE = 1.2; // Darstellungsgröße (VexFlow zeichnet 10 px Linienabstand)
const SYS_H = 200; // Höhe eines Systems (logische Pixel)
const LEFT = 24; // Platz für die Klammer
const BASS_DY = 85; // Abstand Violin- zu Bass-System

const SHARP = ['c', 'c', 'd', 'd', 'e', 'f', 'f', 'g', 'g', 'a', 'a', 'b'];
const SHARP_ACC = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const FLAT = ['c', 'd', 'd', 'e', 'e', 'f', 'g', 'g', 'a', 'a', 'b', 'b'];
const FLAT_ACC = [0, -1, 0, -1, 0, 0, -1, 0, -1, 0, -1, 0];

export interface SheetState {
  isCurrent(i: number): boolean;
  isDone(i: number): boolean;
  isMissed?(i: number): boolean;
  pos: number;
  notes: PlayNote[];
}

interface BarLayout {
  sys: number;
  startBeat: number;
  endBeat: number;
  x0: number; // Beginn des Notenbereichs
  x1: number; // Taktende
  points: [number, number][]; // (Liedschlag, x) der Notenanfänge
}

export class SheetView {
  private noteEls = new Map<number, SVGElement[]>();
  private state = new Map<number, string>();
  private bars: BarLayout[] = [];
  private playhead: HTMLDivElement;
  private host: HTMLDivElement;
  private curSys = -1;
  private width = 0;
  private key = '';

  constructor(private el: HTMLElement) {
    this.host = document.createElement('div');
    this.host.className = 'sheet-host';
    this.playhead = document.createElement('div');
    this.playhead.className = 'sheet-playhead';
    el.append(this.host, this.playhead);
  }

  /** Neu zeichnen, wenn Lied, Hand oder Breite sich geändert haben. */
  render(song: Song, notes: PlayNote[], keyId: string) {
    const width = this.el.clientWidth;
    if (!width) return;
    if (keyId === this.key && Math.abs(width - this.width) < 2) return;
    this.key = keyId;
    this.width = width;
    this.noteEls.clear();
    this.state.clear();
    this.bars = [];
    this.curSys = -1;
    this.host.innerHTML = '';

    const meter = meterOf(song);
    const timeSig = `${meter.num}/${meter.den}`;
    const measures = buildMeasures(notes, song);
    const flats = !!song.flats;
    const W = width / SCALE;

    // Takte auf Zeilen verteilen: Mindestbreite nach Notenzahl
    const minW = (m: SheetMeasure) => 36 + 24 * Math.max(m.hands.right.length, m.hands.left.length, 2);
    const systems: SheetMeasure[][] = [];
    let line: SheetMeasure[] = [];
    let used = 0;
    for (const m of measures) {
      const head = line.length ? 0 : systems.length ? 50 : 80;
      if (line.length && (used + minW(m) + head > W - LEFT - 10 || line.length >= 6)) {
        systems.push(line);
        line = [];
        used = 0;
      }
      line.push(m);
      used += minW(m);
    }
    if (line.length) systems.push(line);

    const renderer = new Renderer(this.host as HTMLDivElement, Renderer.Backends.SVG);
    const H = systems.length * SYS_H + 20;
    renderer.resize(W, H);
    const ctx = renderer.getContext();
    const ties: StaveTie[] = [];
    const pendingTie = { right: null as StaveNote | null, left: null as StaveNote | null };

    systems.forEach((sysBars, si) => {
      const y = 10 + si * SYS_H;
      const head = si === 0 ? 80 : 50;
      const total = sysBars.reduce((a, m) => a + minW(m), 0);
      const free = W - LEFT - 10 - head;
      let x = LEFT;
      sysBars.forEach((m, bi) => {
        const w = (minW(m) / total) * free + (bi === 0 ? head : 0);
        const treble = new Stave(x, y, w);
        const bass = new Stave(x, y + BASS_DY, w);
        if (bi === 0) {
          treble.addClef('treble');
          bass.addClef('bass');
          if (si === 0) {
            treble.addTimeSignature(timeSig);
            bass.addTimeSignature(timeSig);
          }
        }
        const nsx = Math.max(treble.getNoteStartX(), bass.getNoteStartX());
        treble.setNoteStartX(nsx);
        bass.setNoteStartX(nsx);
        treble.setContext(ctx).draw();
        bass.setContext(ctx).draw();
        if (bi === 0) {
          new StaveConnector(treble, bass).setType('brace').setContext(ctx).draw();
          new StaveConnector(treble, bass).setType('singleLeft').setContext(ctx).draw();
        }
        new StaveConnector(treble, bass).setType('singleRight').setContext(ctx).draw();

        const mk = (hand: Hand) => {
          const clef = hand === 'right' ? 'treble' : 'bass';
          const acc = new Map<string, number>(); // Vorzeichen gelten bis zum Taktende
          const vexNotes: StaveNote[] = [];
          const idx: number[] = [];
          for (const it of m.hands[hand]) {
            const n = this.makeNote(it, clef, flats, acc, pendingTie[hand] !== null);
            vexNotes.push(n);
            idx.push(it.index);
            if (pendingTie[hand]) {
              ties.push(new StaveTie({ firstNote: pendingTie[hand], lastNote: n, firstIndexes: [0], lastIndexes: [0] }));
              pendingTie[hand] = null;
            }
            if (it.midi !== null && it.tieNext) pendingTie[hand] = n;
          }
          const voice = new Voice({ numBeats: meter.num, beatValue: meter.den }).setMode(Voice.Mode.SOFT).addTickables(vexNotes);
          return { voice, vexNotes, idx, items: m.hands[hand] };
        };
        const r = mk('right');
        const l = mk('left');
        const fw = Math.max(20, treble.getNoteEndX() - nsx - 12);
        new Formatter().joinVoices([r.voice]).joinVoices([l.voice]).format([r.voice, l.voice], fw);
        const beamsOf = (notes: StaveNote[]) => {
          try {
            return Beam.generateBeams(notes as StemmableNote[], { groups: Beam.getDefaultBeamGroups(timeSig) });
          } catch {
            return [];
          }
        };
        const rb = beamsOf(r.vexNotes);
        const lb = beamsOf(l.vexNotes);
        r.voice.draw(ctx, treble);
        l.voice.draw(ctx, bass);
        [...rb, ...lb].forEach((b) => b.setContext(ctx).draw());

        const points: [number, number][] = [];
        for (const v of [r, l]) {
          v.vexNotes.forEach((n, k) => {
            const it = v.items[k];
            points.push([m.startBeat + it.startQ / meter.beatQ, n.getAbsoluteX()]);
            const i = v.idx[k];
            if (i < 0) return;
            const svg = n.getSVGElement();
            if (!svg) return;
            const list = this.noteEls.get(i) ?? [];
            list.push(svg);
            this.noteEls.set(i, list);
          });
        }
        points.sort((a, b) => a[0] - b[0]);
        this.bars.push({ sys: si, startBeat: m.startBeat, endBeat: m.endBeat, x0: nsx, x1: x + w, points });
        x += w;
      });
    });
    for (const t of ties) {
      try {
        t.setContext(ctx).draw();
      } catch {
        /* Bogen über Zeilenende: auslassen */
      }
    }
    const svg = this.host.querySelector('svg')!;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.width = `${width}px`;
    svg.style.height = `${H * SCALE}px`;
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    this.host.style.width = '';
    this.host.style.height = '';
  }

  private makeNote(it: SheetItem, clef: string, flats: boolean, acc: Map<string, number>, tiedIn: boolean): StaveNote {
    if (it.midi === null) {
      const n = new StaveNote({ keys: [clef === 'treble' ? 'b/4' : 'd/3'], duration: it.dur + 'r', clef });
      if (it.dots) Dot.buildAndAttach([n], { all: true });
      return n;
    }
    const pc = pitchClass(it.midi);
    const letter = (flats ? FLAT : SHARP)[pc];
    const alter = (flats ? FLAT_ACC : SHARP_ACC)[pc];
    const oct = octave(it.midi);
    const n = new StaveNote({ keys: [`${letter}/${oct}`], duration: it.dur, clef, autoStem: true });
    const k = `${letter}${oct}`;
    const cur = acc.get(k) ?? 0;
    if (alter !== cur && !tiedIn) n.addModifier(new Accidental(alter === 1 ? '#' : alter === -1 ? 'b' : 'n'), 0);
    acc.set(k, alter);
    if (it.dots) Dot.buildAndAttach([n], { all: true });
    return n;
  }

  /** Farben und Position aktualisieren (jedes Bild, ändert nur, was sich geändert hat). */
  update(s: SheetState) {
    for (const [i, els] of this.noteEls) {
      const n = s.notes[i];
      const st = !n.required
        ? 'n-other'
        : s.isMissed?.(i)
          ? 'n-miss'
          : s.isDone(i)
            ? 'n-done'
            : s.isCurrent(i)
              ? 'n-cur'
              : '';
      if (this.state.get(i) === st) continue;
      this.state.set(i, st);
      for (const e of els) e.setAttribute('class', `vf-stavenote ${st}`);
    }
    this.movePlayhead(s.pos);
  }

  private movePlayhead(pos: number) {
    if (!this.bars.length) return;
    const b = this.bars.find((x) => pos < x.endBeat) ?? this.bars[this.bars.length - 1];
    let x: number;
    if (pos <= b.startBeat) x = b.points[0]?.[1] ?? b.x0;
    else {
      const pts = [...b.points, [b.endBeat, b.x1 - 6] as [number, number]];
      let k = 0;
      while (k < pts.length - 1 && pts[k + 1][0] <= pos) k++;
      const [p0, x0] = pts[k];
      const [p1, x1] = pts[Math.min(k + 1, pts.length - 1)];
      x = p1 > p0 ? x0 + ((pos - p0) / (p1 - p0)) * (x1 - x0) : x0;
    }
    const top = (b.sys * SYS_H + 10 - 15) * SCALE;
    this.playhead.style.transform = `translate(${x * SCALE + 4}px, ${top}px)`;
    this.playhead.style.height = `${(BASS_DY + 70) * SCALE}px`;
    if (b.sys !== this.curSys) {
      this.curSys = b.sys;
      // aktuelle Zeile oben halten, die nächste ist darunter sichtbar
      const target = Math.max(0, top - 10);
      if (typeof this.el.scrollTo === 'function') this.el.scrollTo({ top: target, behavior: 'smooth' });
      else this.el.scrollTop = target;
    }
  }

  /** nach dem Ein-/Ausblenden neu zeichnen lassen */
  invalidate() {
    this.key = '';
  }
}
