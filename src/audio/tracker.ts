// Anschlagserkennung und Stabilitätsprüfung.
// Pro Anschlag (Onset) wird höchstens EIN Ergebnis gemeldet: ein stabiler Ton oder "unklar".
// Danach wird bis zum nächsten erkannten Anschlag nichts mehr gewertet – ein ausklingender Ton
// kann also keine neue Aufgabe beantworten.
import type { Frame } from './analyze';
import { freqToMidiFloat, median } from '../notes';

export interface TrackerOptions {
  threshold: number; // Mindestpegel (RMS), aus der Raumruhe-Kalibrierung
  onsetRatio: number; // Pegelanstieg gegenüber dem Minimum der letzten lookbackMs (1,5 ≈ +3,5 dB)
  rearmRatio: number; // unter diesem Verhältnis gilt der Anstieg als beendet -> neuer Anschlag möglich
  lookbackMs: number;
  refractoryMs: number; // Mindestabstand zweier Anschläge
  settleMs: number; // Einschwingen nach dem Anschlag überspringen
  minClarity: number; // Pitchy-Klarheit, ab der ein Fenster als Tonhöhenmessung zählt
  stableFrames: number; // so viele aufeinanderfolgende Fenster müssen übereinstimmen
  toleranceCents: number; // maximale Abweichung der Fenster vom Median
  timeoutMs: number; // ohne stabilen Ton bis dahin -> "unklar"
  maxDriftCents: number; // stabiler Ton darf so weit von der ersten Messung nach dem Anschlag abweichen (Klavier: kaum; Stimme: gleitet)
}

export const DEFAULT_TRACKER: TrackerOptions = {
  threshold: 0.01,
  onsetRatio: 1.5,
  rearmRatio: 1.15,
  lookbackMs: 150,
  refractoryMs: 120,
  settleMs: 40,
  minClarity: 0.88,
  stableFrames: 4,
  toleranceCents: 15,
  timeoutMs: 900,
  maxDriftCents: 50,
};

export type TrackerEvent =
  | { type: 'onset'; t: number }
  | { type: 'note'; t: number; freq: number; onsetT: number }
  | { type: 'unclear'; t: number; onsetT: number; reason: 'timeout' | 'faded' | 'drift' };

type State = 'idle' | 'collecting' | 'done';

export class OnsetTracker {
  opts: TrackerOptions;
  private history: Frame[] = [];
  private state: State = 'idle';
  private armed = true;
  private onsetT = -Infinity;
  private run: { m: number; f: number }[] = [];
  private firstM: number | null = null;

  constructor(opts: Partial<TrackerOptions> = {}) {
    this.opts = { ...DEFAULT_TRACKER, ...opts };
  }

  setThreshold(th: number) {
    this.opts.threshold = th;
  }

  reset() {
    this.history = [];
    this.state = 'idle';
    this.armed = true;
    this.onsetT = -Infinity;
    this.run = [];
  }

  /** Ein Messfenster verarbeiten; liefert 0..2 Ereignisse. */
  push(fr: Frame): TrackerEvent[] {
    const o = this.opts;
    const events: TrackerEvent[] = [];

    // Minimum der jüngsten Vergangenheit (ohne aktuelles Fenster)
    while (this.history.length && this.history[0].t < fr.t - o.lookbackMs) this.history.shift();
    const floor = this.history.length ? Math.min(...this.history.map((h) => h.rms)) : 0;
    this.history.push(fr);
    const ratio = fr.rms / Math.max(floor, 1e-6);

    if (!this.armed && ratio < o.rearmRatio) this.armed = true;

    const isOnset =
      this.armed && fr.rms >= o.threshold && ratio >= o.onsetRatio && fr.t - this.onsetT >= o.refractoryMs;

    if (isOnset) {
      // Ein laufender, unentschiedener Anschlag wird durch den neuen ersetzt (zählt nicht als Fehler).
      this.armed = false;
      this.onsetT = fr.t;
      this.state = 'collecting';
      this.run = [];
      this.firstM = null;
      events.push({ type: 'onset', t: fr.t });
      return events;
    }

    if (this.state !== 'collecting') return events;

    const since = fr.t - this.onsetT;
    if (fr.rms < o.threshold) {
      this.state = 'done';
      events.push({ type: 'unclear', t: fr.t, onsetT: this.onsetT, reason: 'faded' });
      return events;
    }
    if (since > o.timeoutMs) {
      this.state = 'done';
      events.push({ type: 'unclear', t: fr.t, onsetT: this.onsetT, reason: 'timeout' });
      return events;
    }
    if (since < o.settleMs) return events;
    if (fr.freq === null || fr.clarity < o.minClarity) return events; // unsicheres Fenster: überspringen

    const m = freqToMidiFloat(fr.freq);
    if (this.firstM === null) this.firstM = m;
    this.run.push({ m, f: fr.freq });
    if (this.run.length > o.stableFrames) this.run.shift();
    // Ausreißer bricht die Serie ab, neues Fenster beginnt eine neue Serie
    const med = median(this.run.map((r) => r.m));
    if (this.run.some((r) => Math.abs(r.m - med) * 100 > o.toleranceCents)) {
      this.run = [{ m, f: fr.freq }];
      return events;
    }
    if (this.run.length >= o.stableFrames) {
      this.state = 'done';
      if (Math.abs(med - this.firstM!) * 100 > o.maxDriftCents) {
        // Tonhöhe ist erst nach dem Anschlag dorthin geglitten: kein Klavierton (z. B. Stimme)
        events.push({ type: 'unclear', t: fr.t, onsetT: this.onsetT, reason: 'drift' });
        return events;
      }
      events.push({ type: 'note', t: fr.t, freq: median(this.run.map((r) => r.f)), onsetT: this.onsetT });
    }
    return events;
  }
}
