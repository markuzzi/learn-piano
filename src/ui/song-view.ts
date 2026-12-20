// Liedmodus-Ansicht: fallende Balken über der Klaviatur (Canvas), Wartemodus.
import { germanPitchName } from '../notes';
import { SONGS, SongSession, notesForHand, type Hand, type Song } from '../songs';
import type { Keyboard } from './keyboard';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const BEST_KEY = 'learn-piano.songs.v1';
const BEATS_VISIBLE = 6;

function loadBest(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
  } catch {
    return {};
  }
}

const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

export class SongView {
  private canvas = $<HTMLCanvasElement>('songCanvas');
  private ctx = this.canvas.getContext('2d')!;
  private songSel = $<HTMLSelectElement>('songSel');
  private handSel = $<HTMLSelectElement>('handSel');
  private tempo = $<HTMLInputElement>('tempo');
  private status = $('songStatus');
  private overlay = $('songOverlay');
  private session: SongSession | null = null;
  private song: Song = SONGS[0];
  private playing = false;
  private raf = 0;
  private last = 0;
  private best = loadBest();
  private flashHit = 0;
  active = false;

  constructor(private kbd: Keyboard) {
    this.fillSongs();
    this.songSel.onchange = () => this.select();
    this.handSel.onchange = () => this.reset();
    this.tempo.oninput = () => ($('tempoVal').textContent = this.tempo.value);
    $('songStart').onclick = () => (this.playing ? this.pause() : this.start());
    $('songRestart').onclick = () => {
      this.reset();
      this.start();
    };
    window.addEventListener('resize', () => this.active && this.draw());
    this.select();
  }

  private fillSongs() {
    const lv = { five: 'Fünf-Finger-Lage', octave: 'Oktave', wide: 'Klangraum 2' } as const;
    this.songSel.innerHTML = SONGS.map((s) => {
      const b = Math.max(this.best[`${s.id}/right`] ?? 0, this.best[`${s.id}/left`] ?? 0);
      return `<option value="${s.id}">${s.title} (${lv[s.level]})${b ? ' ' + starText(b) : ''}</option>`;
    }).join('');
    this.songSel.value = this.song.id;
  }

  private get hand(): Hand {
    return this.handSel.value as Hand;
  }

  private select() {
    this.song = SONGS.find((s) => s.id === this.songSel.value) ?? SONGS[0];
    this.tempo.value = String(this.song.bpm);
    $('tempoVal').textContent = this.tempo.value;
    this.reset();
  }

  reset() {
    this.pause();
    this.clearTarget();
    this.session = new SongSession(notesForHand(this.song, this.hand));
    this.overlay.hidden = false;
    const b = this.best[`${this.song.id}/${this.hand}`];
    this.overlay.innerHTML = `<b>${this.song.title}</b><span>${this.hand === 'right' ? 'Rechte Hand' : 'Linke Hand'} · ${
      this.session.notes.length
    } Töne${b ? ` · Bestes: ${starText(b)}` : ''}</span><span class="small">Tippe „Start“. Jeder Balken wartet an der Klaviatur, bis du die Taste spielst.</span>`;
    this.updateStatus();
    this.draw();
  }

  show() {
    this.active = true;
    requestAnimationFrame(() => this.draw());
  }

  hide() {
    this.active = false;
    this.pause();
    this.clearTarget();
  }

  private start() {
    if (!this.session || this.session.finished) this.reset();
    this.overlay.hidden = true;
    this.playing = true;
    $('songStart').textContent = 'Pause';
    this.last = performance.now();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.loop);
  }

  private pause() {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    $('songStart').textContent = 'Start';
  }

  private loop = (now: number) => {
    if (!this.playing || !this.session) return;
    const dt = Math.min(0.1, (now - this.last) / 1000); // nach Hänger nicht springen
    this.last = now;
    this.session.advance(dt, Number(this.tempo.value));
    this.updateTarget();
    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  private targetMidi: number | null = null;
  private clearTarget() {
    if (this.targetMidi !== null) this.kbd.unmark(this.targetMidi, 'target');
    this.targetMidi = null;
  }
  private updateTarget() {
    const cur = this.session?.current;
    // Taste zeigen, sobald der Balken die Klaviatur erreicht hat
    const m = cur && this.session!.waiting ? cur.midi : null;
    if (m === this.targetMidi) return;
    this.clearTarget();
    if (m !== null) {
      this.kbd.mark(m, 'target');
      this.targetMidi = m;
    }
  }

  /** Gespielter Ton (Mikrofon oder Bildschirmtaste). */
  onPlayed(midi: number) {
    if (!this.session) return;
    if (!this.playing) {
      if (this.session.finished) return;
      this.start(); // erster Ton startet das Lied
    }
    const r = this.session.play(midi);
    if (r === 'miss') this.kbd.flash(midi, 'wrong');
    if (r === 'hit' || r === 'done') {
      this.kbd.flash(midi, 'correct', 250);
      this.flashHit = performance.now();
    }
    this.updateTarget();
    this.updateStatus();
    if (r === 'done') this.finish();
  }

  private finish() {
    const ses = this.session!;
    this.pause();
    this.clearTarget();
    const stars = ses.stars();
    const key = `${this.song.id}/${this.hand}`;
    const prev = this.best[key] ?? 0;
    if (stars > prev) {
      this.best[key] = stars;
      try {
        localStorage.setItem(BEST_KEY, JSON.stringify(this.best));
      } catch {
        /* ignorieren */
      }
      this.fillSongs();
    }
    this.overlay.hidden = false;
    this.overlay.innerHTML = `<b>Geschafft!</b><span class="stars">${starText(stars)}</span><span>${
      ses.misses === 0 ? 'Ohne Fehler!' : `${ses.misses} Fehler`
    }${stars > prev && prev > 0 ? ' · Neuer Bestwert!' : ''}</span><span class="small">„Neu“ spielt das Lied noch einmal.</span>`;
    this.draw();
  }

  private updateStatus() {
    const s = this.session;
    if (!s) return;
    this.status.textContent = `Ton ${Math.min(s.index + 1, s.notes.length)}/${s.notes.length} · Fehler ${s.misses}`;
  }

  draw() {
    if (!this.active) return;
    const c = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const box = c.getBoundingClientRect();
    if (c.width !== Math.round(box.width * dpr) || c.height !== Math.round(box.height * dpr)) {
      c.width = Math.round(box.width * dpr);
      c.height = Math.round(box.height * dpr);
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = box.width;
    const H = box.height;
    const css = getComputedStyle(document.documentElement);
    const col = (v: string) => css.getPropertyValue(v).trim();
    ctx.clearRect(0, 0, W, H);

    // Hilfslinien je C-Taste
    ctx.fillStyle = col('--line');
    for (let m = this.kbd.lo; m <= this.kbd.hi; m += 1) {
      if (m % 12 !== 0) continue;
      const r = this.kbd.keyRect(m);
      if (r) ctx.fillRect(r.left - box.left, 0, 1, H);
    }

    const s = this.session;
    if (!s) return;
    const ppb = H / BEATS_VISIBLE;
    const now = performance.now();
    s.notes.forEach((n, i) => {
      if (i < s.index - 2) return;
      const bottom = H - (n.start - s.pos) * ppb;
      const top = bottom - n.dur * ppb + 3;
      if (top > H || bottom < 0) return;
      const r = this.kbd.keyRect(n.midi);
      if (!r) return;
      const black = [1, 3, 6, 8, 10].includes(n.midi % 12);
      const x = r.left - box.left + 2;
      const w = r.width - 4;
      const isCur = i === s.index;
      const done = i < s.index;
      let fill = done ? col('--ok') : col('--accent');
      ctx.globalAlpha = done ? 0.5 : isCur ? 1 : 0.75;
      if (isCur && s.waiting) {
        ctx.shadowColor = fill;
        ctx.shadowBlur = 12 + 6 * Math.sin(now / 150);
      }
      ctx.fillStyle = fill;
      roundRect(ctx, x, top, w, bottom - top, Math.min(8, w / 3));
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
      // Name unten im Balken
      if (bottom - top > 18) {
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${black ? 12 : 15}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(germanPitchName(n.midi), x + w / 2, bottom - 7);
      }
    });
    // Trefferlinie
    const glow = Math.max(0, 1 - (now - this.flashHit) / 300);
    ctx.fillStyle = glow ? col('--ok') : col('--muted');
    ctx.globalAlpha = 0.4 + 0.6 * glow;
    ctx.fillRect(0, H - 2, W, 2);
    ctx.globalAlpha = 1;
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, h / 2, w / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
