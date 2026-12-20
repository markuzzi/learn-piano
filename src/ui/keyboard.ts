// Bildschirmklaviatur als SVG: zeigt Ziel/erkannte Taste und dient als Eingabe ohne Mikrofon.
import { germanName, isWhite, octave, pitchClass } from '../notes';

const NS = 'http://www.w3.org/2000/svg';
const WW = 40; // Breite weiße Taste (SVG-Einheiten)
const WH = 160;
const BW = 24;
const BH = 100;

export type KeyMark = 'target' | 'correct' | 'wrong' | 'played';

export class Keyboard {
  svg!: SVGSVGElement;
  private keys = new Map<number, SVGRectElement>();
  private onPress: (midi: number) => void = () => {};

  constructor(
    private container: HTMLElement,
    public lo = 36, // C2
    public hi = 88, // E6
  ) {
    this.build();
  }

  /** Tonumfang ändern (z. B. volle Klaviatur A0–C8); zeichnet die Klaviatur neu. */
  setRange(lo: number, hi: number) {
    if (lo === this.lo && hi === this.hi) return;
    this.lo = lo;
    this.hi = hi;
    this.svg.remove();
    this.keys.clear();
    this.build();
  }

  private build() {
    const { lo, hi, container } = this;
    const whites = [];
    for (let m = lo; m <= hi; m++) if (isWhite(m)) whites.push(m);
    const width = whites.length * WW;
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('viewBox', `0 0 ${width} ${WH}`);
    this.svg.classList.add('keyboard');
    // große Klaviatur: Tasten dürfen schmal werden (nur Anzeige); sonst Mindestbreite zum Tippen
    this.svg.style.minWidth = whites.length > 36 ? '0' : `${whites.length * 30}px`;

    const xOf = new Map<number, number>();
    whites.forEach((m, i) => xOf.set(m, i * WW));
    const gW = document.createElementNS(NS, 'g');
    const gB = document.createElementNS(NS, 'g');
    for (let m = lo; m <= hi; m++) {
      const r = document.createElementNS(NS, 'rect');
      r.dataset.midi = String(m);
      if (isWhite(m)) {
        r.setAttribute('x', String(xOf.get(m)! + 0.5));
        r.setAttribute('y', '0');
        r.setAttribute('width', String(WW - 1));
        r.setAttribute('height', String(WH));
        r.setAttribute('rx', '3');
        r.setAttribute('class', 'key white');
        gW.appendChild(r);
        if (pitchClass(m) === 0) {
          const t = document.createElementNS(NS, 'text');
          t.setAttribute('x', String(xOf.get(m)! + WW / 2));
          t.setAttribute('y', String(WH - 10));
          t.setAttribute('class', m === 60 ? 'klabel middle' : 'klabel');
          t.textContent = `C${octave(m)}`;
          gW.appendChild(t);
        }
      } else {
        const x = xOf.get(m - 1)! + WW - BW / 2;
        r.setAttribute('x', String(x));
        r.setAttribute('y', '0');
        r.setAttribute('width', String(BW));
        r.setAttribute('height', String(BH));
        r.setAttribute('rx', '2');
        r.setAttribute('class', 'key black');
        gB.appendChild(r);
      }
      const title = document.createElementNS(NS, 'title');
      title.textContent = germanName(m);
      r.appendChild(title);
      this.keys.set(m, r);
    }
    this.svg.append(gW, gB);
    container.appendChild(this.svg);

    this.svg.addEventListener('pointerdown', (e) => {
      const el = e.target as Element;
      const midi = Number((el as SVGElement).dataset?.midi ?? NaN);
      if (!Number.isFinite(midi)) return;
      e.preventDefault();
      el.classList.add('pressed');
      setTimeout(() => el.classList.remove('pressed'), 150);
      this.onPress(midi);
    });
  }

  onKey(fn: (midi: number) => void) {
    this.onPress = fn;
  }

  clear() {
    for (const r of this.keys.values()) r.classList.remove('target', 'correct', 'wrong', 'played');
  }

  mark(midi: number, kind: KeyMark) {
    this.keys.get(midi)?.classList.add(kind);
  }

  /** Taste in den sichtbaren Bereich scrollen (nur relevant im Hochformat). */
  reveal(midi: number) {
    const r = this.keys.get(midi);
    if (!r || this.container.scrollWidth <= this.container.clientWidth) return;
    const bb = r.getBoundingClientRect();
    const cb = this.container.getBoundingClientRect();
    this.container.scrollLeft += bb.left + bb.width / 2 - (cb.left + cb.width / 2);
  }

  /** Bildschirm-Rechteck einer Taste (für die fallenden Balken im Liedmodus). */
  keyRect(midi: number): DOMRect | undefined {
    return this.keys.get(midi)?.getBoundingClientRect();
  }

  /** Taste kurz markieren und danach die Markierung wieder entfernen. */
  flash(midi: number, kind: KeyMark, ms = 400) {
    const r = this.keys.get(midi);
    if (!r) return;
    r.classList.add(kind);
    setTimeout(() => r.classList.remove(kind), ms);
  }

  unmark(midi: number, kind: KeyMark) {
    this.keys.get(midi)?.classList.remove(kind);
  }

  inRange(midi: number) {
    return midi >= this.lo && midi <= this.hi;
  }
}
