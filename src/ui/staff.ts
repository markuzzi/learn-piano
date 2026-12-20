// Notensystem mit einer Note, gerendert als SVG mit VexFlow (Bravura-Schrift, lokal gebündelt).
import { Formatter, Renderer, Stave, StaveNote, Voice } from 'vexflow/bravura';
import { type Clef, vexKey } from '../notes';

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

/** label: optionaler Notenname unter dem System (Lernhilfe) */
export function renderNote(el: HTMLElement, clef: Clef, midi: number, label?: string) {
  el.innerHTML = '';
  const renderer = new Renderer(el as HTMLDivElement, Renderer.Backends.SVG);
  renderer.resize(W, H);
  const ctx = renderer.getContext();
  const stave = new Stave(10, 20, W - 20);
  stave.addClef(clef);
  stave.setContext(ctx).draw();
  const note = new StaveNote({ keys: [vexKey(midi)], duration: 'w', clef, alignCenter: true });
  const voice = new Voice({ numBeats: 4, beatValue: 4 }).addTickables([note]);
  new Formatter().joinVoices([voice]).format([voice], W - 90);
  voice.draw(ctx, stave);
  const svg = el.querySelector('svg')!;
  if (label) {
    // Name als eigener Text unter dem System: verschiebt die Note nicht (anders als eine VexFlow-Beschriftung)
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.textContent = label;
    t.setAttribute('x', String((note.getNoteHeadBeginX() + note.getNoteHeadEndX()) / 2));
    t.setAttribute('y', String(H - 8));
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('stroke', 'none');
    t.setAttribute('style', 'font: bold 15px system-ui, sans-serif');
    svg.appendChild(t);
  }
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
