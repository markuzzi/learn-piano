// Mikrofonzugriff: getUserMedia + Web Audio, Verarbeitung ausschließlich lokal.
// Es wird nichts aufgezeichnet oder gespeichert; bei stop() werden alle Spuren beendet.
import { FrameAnalyzer, type Frame } from './analyze';

export const WINDOW = 4096; // ~85 ms bei 48 kHz: reicht bis E2 (82 Hz) mit mehreren Perioden

export class Microphone {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private buf = new Float32Array(WINDOW);
  private analyzer = new FrameAnalyzer(WINDOW);
  private raf = 0;
  private listeners = new Set<(f: Frame) => void>();

  get running() {
    return this.stream !== null;
  }

  onFrame(fn: (f: Frame) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  async start() {
    if (this.running) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
      throw new Error('Mikrofon nur über HTTPS oder localhost verfügbar.');
    // Signalverarbeitung des Telefons abschalten: sie verfälscht Pegel und dämpft Klaviertöne.
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
    try {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      await this.ctx.resume();
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = WINDOW;
      this.analyser.smoothingTimeConstant = 0;
      src.connect(this.analyser); // bewusst NICHT mit ctx.destination verbunden (keine Rückkopplung)
      this.loop();
    } catch (e) {
      await this.stop();
      throw e;
    }
  }

  private loop = () => {
    if (!this.analyser || !this.ctx) return;
    this.analyser.getFloatTimeDomainData(this.buf);
    const frame = this.analyzer.analyze(this.buf, this.ctx.sampleRate, performance.now());
    for (const fn of this.listeners) fn(frame);
    this.raf = requestAnimationFrame(this.loop);
  };

  async stop() {
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.analyser?.disconnect();
    this.analyser = null;
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx && ctx.state !== 'closed') await ctx.close();
  }
}
