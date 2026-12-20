// Notensystem mit einer Note, gerendert als SVG mit VexFlow (Bravura-Schrift, lokal gebündelt).
import { Accidental, Formatter, Renderer, Stave, StaveNote, Voice } from 'vexflow/bravura';
import type { Clef } from '../notes';
import { vexSpelled } from '../exercises';

const W = 200;
const H = 150;

export async function fontsReady() {
  try {
    await document.fonts.load('30px Bravura');
    await document.fonts.ready;
  } catch {
    /* zur Not mit Ersatzschrift */
  }
}

export interface StaffNote {
  midi: number;
  alt?: number; // Schreibweise schwarzer Tasten: +1 = ♯, −1 = ♭
  label?: string; // Name unter der Note
  done?: boolean; // schon gespielt (blass)
}

/** label: optionaler Notenname unter dem System (Lernhilfe) */
export function renderNote(el: HTMLElement, clef: Clef, midi: number, label?: string) {
  renderStaff(el, clef, [{ midi, label }]);
}

/**
 * Eine Note (mittig, ganze Note), zwei Noten nacheinander (Intervall) oder ein leeres System
 * mit Text in der Mitte (Gehörtraining: `center`).
 */
export function renderStaff(el: HTMLElement, clef: Clef, items: StaffNote[], center?: string) {
  el.innerHTML = '';
  const renderer = new Renderer(el as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(W, H);
  const ctx = renderer.getContext();
  const stave = new Stave(10, 20, W - 20);
  stave.addClef(clef);
  stave.setContext(ctx).draw();
  const single = items.length === 1;
  const notes = items.map((it) => {
    const { key, acc } = vexSpelled(it.midi, it.alt);
    const n = new StaveNote({ keys: [key], duration: single ? 'w' : 'h', clef, alignCenter: single });
    if (acc) n.addModifier(new Accidental(acc), 0);
    return n;
  });
  if (notes.length) {
    const voice = new Voice({ numBeats: 4, beatValue: 4 }).addTickables(notes);
    new Formatter().joinVoices([voice]).format([voice], W - 90);
    voice.draw(ctx, stave);
  }
  const svg = el.querySelector('svg')!;
  const text = (str: string, x: number, y: number, size: number) => {
    // eigener Text statt VexFlow-Beschriftung: verschiebt die Note nicht
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.textContent = str;
    t.setAttribute('x', String(x));
    t.setAttribute('y', String(y));
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('stroke', 'none');
    t.setAttribute('style', `font: bold ${size}px system-ui, sans-serif`);
    svg.appendChild(t);
  };
  items.forEach((it, i) => {
    const n = notes[i];
    if (it.done) n.getSVGElement()?.setAttribute('opacity', '0.35');
    if (it.label) text(it.label, (n.getNoteHeadBeginX() + n.getNoteHeadEndX()) / 2, H - 8, single ? 15 : 13);
  });
  if (center) text(center, W / 2 + 15, 72, 30);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.style.width = '';
  svg.style.height = '';
  el.style.width = '';
  el.style.height = '';
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Note im ${clef === 'treble' ? 'Violin' : 'Bass'}schlüssel`);
}
