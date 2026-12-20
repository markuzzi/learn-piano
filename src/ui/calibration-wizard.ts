// Kalibrierassistent: Raumruhe -> A4 dreimal -> C4-Oktavprüfung -> speichern.
// Bei Abbruch oder widersprüchlichen Messungen wird nichts gespeichert.
import type { Frame } from '../audio/analyze';
import type { TrackerEvent } from '../audio/tracker';
import {
  A4_SAMPLES,
  checkA4Sample,
  checkC4,
  checkQuiet,
  evaluateA4,
  thresholdFromNoise,
} from '../calibration';
import { germanName } from '../notes';
import { Keyboard } from './keyboard';

type Step = 'intro' | 'noise' | 'noise-failed' | 'a4' | 'a4-failed' | 'c4' | 'done';

export interface WizardHost {
  ensureMic(): Promise<boolean>;
  setThreshold(th: number): void; // für den Tracker während der Kalibrierung
  save(a4: number, threshold: number): void;
  close(): void; // stellt Tracker-Schwelle wieder her
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export class CalibrationWizard {
  private dlg = $<HTMLDialogElement>('cal');
  private text = $('calText');
  private stepEl = $('calStep');
  private list = $('calList');
  private msg = $('calMsg');
  private next = $<HTMLButtonElement>('calNext');
  private retry = $<HTMLButtonElement>('calRetry');
  private kbd: Keyboard;
  private step: Step = 'intro';
  private noise: Frame[] = [];
  private noiseUntil = 0;
  private threshold = 0;
  private a4s: number[] = [];
  private a4 = 440;
  active = false;

  constructor(private host: WizardHost) {
    this.kbd = new Keyboard($('calKbd'), 48, 84);
    $('calCancel').onclick = () => this.cancel();
    this.next.onclick = () => this.advance();
    this.retry.onclick = () => this.restartStep();
    this.dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.cancel();
    });
  }

  open() {
    this.active = true;
    this.go('intro');
    this.dlg.showModal();
  }

  private cancel() {
    this.active = false;
    this.dlg.close();
    this.host.close();
  }

  private setMsg(t: string, kind: '' | 'ok' | 'err' = '') {
    this.msg.textContent = t;
    this.msg.className = `msg ${kind}`;
  }

  private go(step: Step) {
    this.step = step;
    this.list.innerHTML = '';
    this.setMsg('');
    this.kbd.clear();
    this.retry.hidden = true;
    this.next.hidden = false;
    this.next.disabled = false;
    $('calKbd').hidden = step !== 'a4' && step !== 'c4';
    const n = { intro: '', noise: '1/3', 'noise-failed': '1/3', a4: '2/3', 'a4-failed': '2/3', c4: '3/3', done: '' }[step];
    this.stepEl.textContent = n;
    switch (step) {
      case 'intro':
        this.text.textContent =
          'Stell das Tablet auf das Notenpult und sorg für Ruhe im Raum. Die Kalibrierung misst die Raumruhe, ' +
          'die Stimmung deines Klaviers (A4) und prüft mit C4 die Oktave.';
        this.next.textContent = 'Los';
        break;
      case 'noise':
        this.text.textContent = 'Bitte 3 Sekunden ganz still sein …';
        this.next.hidden = true;
        this.noise = [];
        this.noiseUntil = performance.now() + 3000;
        break;
      case 'a4':
        this.a4s = [];
        this.text.textContent = `A4 ist das A über dem mittleren C (markiert). Spiel es ${A4_SAMPLES}-mal einzeln, kräftig, ohne Pedal, und lass es jeweils kurz klingen.`;
        this.kbd.mark(69, 'target');
        this.next.hidden = true;
        this.renderA4List();
        break;
      case 'c4':
        this.text.textContent = 'Jetzt zur Oktavprüfung das mittlere C (C4) einmal spielen.';
        this.kbd.mark(60, 'target');
        this.next.hidden = true;
        break;
      case 'done':
        this.text.textContent = `Gespeichert: A4 = ${this.a4.toFixed(1)} Hz, Pegelschwelle ${(20 * Math.log10(this.threshold)).toFixed(0)} dBFS.`;
        this.next.textContent = 'Fertig';
        break;
    }
  }

  private restartStep() {
    this.go(this.step === 'a4-failed' ? 'a4' : this.step === 'noise-failed' ? 'noise' : this.step);
  }

  private async advance() {
    if (this.step === 'intro') {
      if (!(await this.host.ensureMic())) {
        this.setMsg('Mikrofon nicht verfügbar. Berechtigung erteilt? Seite über HTTPS geöffnet?', 'err');
        return;
      }
      this.go('noise');
    } else if (this.step === 'done') {
      this.active = false;
      this.dlg.close();
      this.host.close();
    }
  }

  private renderA4List() {
    this.list.innerHTML = '';
    for (let i = 0; i < A4_SAMPLES; i++) {
      const li = document.createElement('li');
      li.textContent = this.a4s[i] ? `${i + 1}. ${this.a4s[i].toFixed(1)} Hz` : `${i + 1}. …`;
      this.list.appendChild(li);
    }
  }

  onFrame(f: Frame) {
    if (this.step !== 'noise') return;
    this.noise.push(f);
    const left = Math.max(0, this.noiseUntil - f.t);
    this.text.textContent = `Bitte ${Math.ceil(left / 1000)} Sekunden ganz still sein …`;
    if (left > 0) return;
    const quiet = checkQuiet(this.noise);
    if (!quiet.ok) {
      this.step = 'noise-failed';
      this.text.textContent = 'Ruhemessung fehlgeschlagen.';
      this.setMsg(quiet.reason, 'err');
      this.retry.hidden = false;
      return;
    }
    const levels = this.noise.map((x) => x.rms);
    this.threshold = thresholdFromNoise(levels);
    this.host.setThreshold(this.threshold);
    const db = (x: number) => (20 * Math.log10(Math.max(x, 1e-6))).toFixed(0);
    const avg = levels.reduce((a, b) => a + b, 0) / levels.length;
    this.go('a4');
    this.setMsg(`Raumruhe ${db(avg)} dBFS → Schwelle ${db(this.threshold)} dBFS.`, 'ok');
  }

  onEvent(e: TrackerEvent) {
    if (e.type === 'onset') return;
    if (this.step === 'a4') {
      if (e.type === 'unclear') return this.setMsg('Nicht eindeutig erkannt – bitte nochmal, einzeln und ohne Pedal.', 'err');
      const chk = checkA4Sample(e.freq);
      if (!chk.ok) return this.setMsg(chk.reason, 'err');
      this.a4s.push(e.freq);
      this.renderA4List();
      this.setMsg(`Messung ${this.a4s.length}: ${e.freq.toFixed(1)} Hz`, 'ok');
      if (this.a4s.length < A4_SAMPLES) return;
      const r = evaluateA4(this.a4s);
      if (!r.ok) {
        this.setMsg(r.reason + ' Nichts gespeichert.', 'err');
        this.retry.hidden = false;
        this.step = 'a4-failed'; // weitere Anschläge ignorieren, bis "Wiederholen"
        return;
      }
      this.a4 = r.a4;
      this.go('c4');
      this.setMsg(
        `Stimmreferenz A4 = ${r.a4.toFixed(1)} Hz (Median, Streuung ${r.spreadCents.toFixed(0)} Cent).`,
        'ok',
      );
    } else if (this.step === 'c4') {
      if (e.type === 'unclear') return this.setMsg('Nicht eindeutig erkannt – bitte C4 nochmal spielen.', 'err');
      const r = checkC4(e.freq, this.a4);
      if (r.ok) {
        this.host.save(this.a4, this.threshold);
        this.go('done');
      } else {
        this.setMsg(
          `Erkannt wurde ${germanName(r.midi)} statt C4. Spiel bitte genau das markierte C. ` +
            'Falls es wieder falsch erkannt wird: Tablet näher ans Klavier stellen.',
          'err',
        );
      }
    }
  }
}
