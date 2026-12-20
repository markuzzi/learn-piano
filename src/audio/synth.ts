// Einfacher Klavierklang mit Web Audio zum Vorspielen der Lieder („Anhören“). Rein lokal, nichts wird aufgenommen.
import { midiToFreq } from '../notes';

type Ctx = AudioContext;
interface Voice {
  osc: OscillatorNode[];
  g: GainNode;
}

// Teiltöne (Vielfache der Grundfrequenz) mit Lautstärke – grob klavierähnlich
const PARTIALS: [number, number][] = [
  [1, 1],
  [2, 0.4],
  [3, 0.15],
  [4, 0.08],
];

export class Synth {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private voices = new Set<Voice>();

  /** Muss aus einer Nutzeraktion (Tippen) heraus aufgerufen werden. */
  ensure(): Ctx {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  get now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  /** Ton zur Audiozeit `when` (Sekunden) für `dur` Sekunden. */
  note(midi: number, when: number, dur: number, vel = 1) {
    const ctx = this.ensure();
    const f = midiToFreq(midi);
    const g = ctx.createGain();
    // tiefe Töne etwas leiser, hohe Teiltöne über ~5 kHz weglassen
    const peak = vel * (midi < 48 ? 0.7 : 0.55);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(peak, when + 0.006);
    g.gain.setTargetAtTime(peak * 0.25, when + 0.01, 0.5); // ausklingen wie eine Saite
    const end = when + Math.max(0.15, dur);
    g.gain.setTargetAtTime(0, end, 0.07); // Taste loslassen
    g.connect(this.master!);
    const osc: OscillatorNode[] = [];
    for (const [k, a] of PARTIALS) {
      if (f * k > 5000) break;
      const o = ctx.createOscillator();
      o.frequency.value = f * k;
      const pg = ctx.createGain();
      pg.gain.value = a / (k === 1 ? 1 : 1 + (midi - 48) / 48); // hohe Töne weniger Obertöne
      o.connect(pg);
      pg.connect(g);
      o.start(when);
      o.stop(end + 0.5);
      osc.push(o);
    }
    const v = { osc, g };
    this.voices.add(v);
    osc[0].onended = () => {
      this.voices.delete(v);
      g.disconnect();
    };
  }

  /** alle klingenden und geplanten Töne sofort beenden */
  stopAll() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const v of this.voices) {
      v.g.gain.cancelScheduledValues(t);
      v.g.gain.setTargetAtTime(0, t, 0.02);
      for (const o of v.osc) {
        try {
          o.stop(t + 0.15);
        } catch {
          /* schon gestoppt */
        }
      }
    }
  }
}
