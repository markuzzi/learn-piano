// Notenblatt-Ansicht im Liedmodus: Klaviersystem (Violin- und Bassschlüssel) mit VexFlow.
// Aktuelle Töne werden farbig hervorgehoben, gespielte grün, verpasste rot; ein Balken zeigt die Position.
import { Accidental, Beam, Dot, Formatter, GhostNote, Renderer, Stave, StaveConnector, StaveNote, StaveTie, Voice, type StemmableNote } from 'vexflow/bravura';
import { buildMeasures, meterOf, type SheetItem, type SheetMeasure } from '../notation';
import { octave, pitchClass } from '../notes';
import type { Hand, PlayNote, Song } from '../songs';

const SCALE = 1.2; // Darstellungsgröße (VexFlow zeichnet 10 px Linienabstand)
const SYS_H = 200; // Höhe eines Systems (logische Pixel)
const HIGH_LEFT = 65; // linke Hand ab F4 im oberen System
const LEFT = 24; // Platz für die Klammer
const BASS_DY = 85; // Abstand Violin- zu Bass-System

const SHARP = ['c', 'c', 'd', 'd', 'e', 'f', 'f', 'g', 'g', 'a', 'a', 'b'];
const SHARP_ACC = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];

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
  /** Fingersätze (kleine Ziffern an den Noten) zeigen */
  showFingers = true;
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
    // Hohe Töne der linken Hand (ab F4), die in eine Pause der rechten fallen, stehen im oberen System –
    // so liest sich das Abwechseln der Hände (z. B. Für Elise) als durchgehende Linie. Die Farbe bleibt je Ton.
    const staffNotes = notes.map((n) =>
      n.hand === 'left' &&
      n.midi >= HIGH_LEFT &&
      !notes.some((r) => r.hand === 'right' && r.start < n.start + n.dur - 1e-6 && n.start < r.start + r.dur - 1e-6)
        ? { ...n, hand: 'right' as Hand }
        : n,
    );
    const measures = buildMeasures(staffNotes, song);
    const flats = !!song.flats;
    const key = song.key ?? 'C';
    const W = width / SCALE;

    const sig = keyAlters(key);
    const keyW = { C: 0, Am: 0, G: 14, Em: 14, F: 14, Dm: 14, D: 26, Bm: 26, Bb: 26, Gm: 26 }[key] ?? 38;
    // Takte auf Zeilen verteilen: Mindestbreite nach Notenzahl
    const minW = (m: SheetMeasure) => 36 + 24 * Math.max(m.hands.right.length, m.hands.left.length, 2);
    const systems: SheetMeasure[][] = [];
    let line: SheetMeasure[] = [];
    let used = 0;
    for (const m of measures) {
      const head = line.length ? 0 : (systems.length ? 50 : 80) + keyW;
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
    const sysOf = new Map<StaveNote, number>();
    const pendingTie = { right: null as StaveNote | null, left: null as StaveNote | null };

    systems.forEach((sysBars, si) => {
      const y = 10 + si * SYS_H;
      const head = (si === 0 ? 80 : 50) + keyW;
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
          if (key !== 'C' && key !== 'Am') {
            treble.addKeySignature(key);
            bass.addKeySignature(key);
          }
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

        // Töne der linken Hand ab F4 stehen (wie im Klaviersatz üblich) im oberen System, Hals nach unten
        // Technik-Übungen (Hände parallel): die linke Hand bleibt im unteren System
        const isHigh = (it: SheetItem) => !song.keepStaves && it.midi !== null && it.midi >= HIGH_LEFT;
        const accMaps: Record<string, Map<string, number>> = { treble: new Map(), bass: new Map() };
        const accOf = (clef: string) => accMaps[clef];
        const mk = (hand: Hand, part: 'main' | 'high' = 'main') => {
          const clef = hand === 'right' || part === 'high' ? 'treble' : 'bass';
          const vexNotes: (StaveNote | GhostNote)[] = [];
          const idx: number[] = [];
          const tieKey = hand;
          for (const it of m.hands[hand]) {
            const high = hand === 'left' && isHigh(it);
            if (part === 'high' && !high) {
              vexNotes.push(new GhostNote({ duration: it.dur + 'd'.repeat(it.dots) }));
              idx.push(-1);
              continue;
            }
            const shown: SheetItem = part === 'main' && high ? { ...it, midi: null, index: -1 } : it;
            const n = this.makeNote(shown, clef, flats, accOf(clef), sig, pendingTie[tieKey] !== null, part === 'high');
            vexNotes.push(n);
            idx.push(shown.index);
            if (shown.midi === null) continue;
            if (pendingTie[tieKey]) {
              const first = pendingTie[tieKey]!;
              if (sysOf.get(first) === si) {
                ties.push(new StaveTie({ firstNote: first, lastNote: n, firstIndexes: [0], lastIndexes: [0] }));
              } else {
                // Haltebogen über das Zeilenende: zwei halbe Bögen
                ties.push(new StaveTie({ firstNote: first, lastNote: null, firstIndexes: [0], lastIndexes: [0] }));
                ties.push(new StaveTie({ firstNote: null, lastNote: n, firstIndexes: [0], lastIndexes: [0] }));
              }
              pendingTie[tieKey] = null;
            }
            if (it.tieNext) {
              pendingTie[tieKey] = n;
              sysOf.set(n, si);
            }
          }
          const voice = new Voice({ numBeats: meter.num, beatValue: meter.den }).setMode(Voice.Mode.SOFT).addTickables(vexNotes);
          return { voice, vexNotes, idx, items: m.hands[hand] };
        };
        const r = mk('right');
        const l = mk('left');
        const lh = m.hands.left.some(isHigh) ? mk('left', 'high') : null;
        const fw = Math.max(20, treble.getNoteEndX() - nsx - 12);
        new Formatter()
          .joinVoices(lh ? [r.voice, lh.voice] : [r.voice])
          .joinVoices([l.voice])
          .format(lh ? [r.voice, lh.voice, l.voice] : [r.voice, l.voice], fw);
        const beamsOf = (all: (StaveNote | GhostNote)[]) => {
          const notes = all.filter((n): n is StaveNote => n instanceof StaveNote);
          try {
            return Beam.generateBeams(notes as StemmableNote[], { groups: Beam.getDefaultBeamGroups(timeSig) });
          } catch {
            return [];
          }
        };
        const rb = beamsOf(r.vexNotes);
        const lb = [...beamsOf(l.vexNotes), ...(lh ? beamsOf(lh.vexNotes) : [])];
        r.voice.draw(ctx, treble);
        lh?.voice.draw(ctx, treble);
        l.voice.draw(ctx, bass);
        [...rb, ...lb].forEach((b) => b.setContext(ctx).draw());

        const points: [number, number][] = [];
        const fingers: [number, number, string][] = [];
        for (const v of lh ? [r, l, lh] : [r, l]) {
          v.vexNotes.forEach((n, k) => {
            const it = v.items[k];
            points.push([m.startBeat + it.startQ / meter.beatQ, n.getAbsoluteX()]);
            const i = v.idx[k];
            if (i < 0 || !(n instanceof StaveNote)) return;
            const svg = n.getSVGElement();
            if (!svg) return;
            const list = this.noteEls.get(i) ?? [];
            const finger = notes[i]?.finger;
            if (finger && this.showFingers && !list.length) {
              // rechte Hand über dem oberen System, linke unter dem unteren – jeweils außerhalb von Kopf und Hals
              const above = v === r;
              let top = n.getYs()[0];
              let bottom = top;
              try {
                const ext = n.getStemExtents();
                top = Math.min(top, ext.topY, ext.baseY);
                bottom = Math.max(bottom, ext.topY, ext.baseY);
              } catch {
                /* ganze Note: kein Hals */
              }
              const st = v === l ? bass : treble;
              const y = above ? Math.min(st.getYForLine(0), top) - 9 : Math.max(st.getYForLine(4), bottom) + 17;
              fingers.push([(n.getNoteHeadBeginX() + n.getNoteHeadEndX()) / 2, y, String(finger)]);
            }
            list.push(svg);
            this.noteEls.set(i, list);
          });
        }
        if (fingers.length) {
          ctx.openGroup('finger');
          ctx.save();
          ctx.setFont('Arial', 9, 'bold');
          for (const [fx, fy, text] of fingers) ctx.fillText(text, fx - 2.8, fy);
          ctx.restore();
          ctx.closeGroup();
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

  private makeNote(
    it: SheetItem,
    clef: string,
    flats: boolean,
    acc: Map<string, number>,
    sig: Record<string, number>,
    tiedIn: boolean,
    stemDown = false,
  ): StaveNote {
    if (it.midi === null) {
      const n = new StaveNote({ keys: [clef === 'treble' ? 'b/4' : 'd/3'], duration: it.dur + 'd'.repeat(it.dots) + 'r', clef });
      if (it.dots) Dot.buildAndAttach([n], { all: true });
      return n;
    }
    // Schreibweise: aus dem Liedtext (Fis/Ges), sonst je nach Lied ♯ oder ♭; Vorzeichen setzt VexFlow je Takt/Tonart
    const pc = pitchClass(it.midi);
    const black = SHARP_ACC[pc] === 1;
    const alter = it.alt !== undefined && (black ? it.alt !== 0 : true) ? it.alt : black ? (flats ? -1 : 1) : 0;
    const natural = it.midi - alter; // Stammton
    const letter = SHARP[pitchClass(natural)];
    const oct = octave(natural);
    const n = new StaveNote({
      keys: [`${letter}${alter === 1 ? '#' : alter === -1 ? 'b' : ''}/${oct}`],
      duration: it.dur + 'd'.repeat(it.dots),
      clef,
      autoStem: !stemDown,
      ...(stemDown ? { stemDirection: -1 } : {}),
    });
    // Vorzeichen: gilt je Tonhöhe bis zum Taktende; Ausgangspunkt ist die Vorzeichnung der Tonart
    const k = `${letter}${oct}`;
    const cur = acc.get(k) ?? sig[letter] ?? 0;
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

const KEY_COUNT: Record<string, number> = {
  C: 0, G: 1, D: 2, A: 3, E: 4, F: -1, Bb: -2, Eb: -3, Ab: -4,
  Am: 0, Em: 1, Bm: 2, 'F#m': 3, 'C#m': 4, Dm: -1, Gm: -2, Cm: -3, Fm: -4,
};

/** Vorzeichnung einer Tonart: Stammton → +1 (♯) oder −1 (♭) */
export function keyAlters(key: string): Record<string, number> {
  const n = KEY_COUNT[key] ?? 0;
  const out: Record<string, number> = {};
  const order = n > 0 ? 'fcgdaeb' : 'beadgcf';
  for (let i = 0; i < Math.abs(n); i++) out[order[i]] = n > 0 ? 1 : -1;
  return out;
}
