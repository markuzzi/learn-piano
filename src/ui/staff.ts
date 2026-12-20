// Notensystem mit einer Note, gerendert als SVG mit VexFlow (Bravura-Schrift, lokal gebündelt).
import { Annotation, Formatter, Renderer, Stave, StaveNote, Voice } from 'vexflow/bravura';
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
  if (label) {
    const a = new Annotation(label).setVerticalJustification(Annotation.VerticalJustify.BOTTOM);
    a.setFont('Academico', 15, 'bold');
    note.addModifier(a, 0);
  }
  const voice = new Voice({ numBeats: 4, beatValue: 4 }).addTickables([note]);
  new Formatter().joinVoices([voice]).format([voice], W - 90);
  voice.draw(ctx, stave);
  const svg = el.querySelector('svg')!;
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
