// Liedmodus-Ansicht: fallende Balken über der Klaviatur (Canvas), Wartemodus.
import { germanPitchName } from '../notes';
import {
  CLASSICS,
  FlowSession,
  GRADE_TEXT,
  SIGHT_KINDS,
  SONGS,
  SongSession,
  autoFinger,
  barCount,
  barErrors,
  blendErrors,
  worstRange,
  notesForHand,
  sightSong,
  sliceSong,
  type Grade,
  type HandChoice,
  type SightKind,
  type Song,
} from '../songs';
import { dayKey } from '../stats';
import { TECHNIQUE_GROUPS } from '../technique';
import type { SongRow } from './progress';
import { defToSong, deleteOwn, loadOwn, upsertOwn, validateDef, type OwnSongDef } from '../own-songs';
import type { Keyboard } from './keyboard';
import { synth } from '../audio/synth';
import { SheetView } from './sheet';
import { noteActivity } from './wakelock';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const BEST_KEY = 'learn-piano.songs.v1';
const WAIT_KEY = 'learn-piano.songwait.v1';
const SHEET_KEY = 'learn-piano.songsheet.v1';
const ACCOMP_KEY = 'learn-piano.accomp.v1';
const LOG_KEY = 'learn-piano.songlog.v1';
const TROUBLE_KEY = 'learn-piano.trouble.v1';
const loadJson = <T>(key: string): T => {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}');
  } catch {
    return {} as T;
  }
};
type SongLog = Record<string, { last: string; n: number }>;

function loadLog(): SongLog {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) || '{}');
  } catch {
    return {};
  }
}
const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignorieren */
  }
};
const GRADE_COLOR: Record<Grade | 'wrong', string> = {
  perfect: '--ok',
  good: '--accent',
  early: '--warn',
  late: '--warn',
  missed: '--err',
  wrong: '--err',
};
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
  private session: SongSession | FlowSession | null = null;
  private waitBox = $<HTMLInputElement>('songWait');
  private clock = { t: 0, pos: 0 }; // Zuordnung Zeit → Liedposition (für Zeitstempel vom Mikrofon)
  private popups: { midi: number; text: string; color: string; t0: number }[] = [];
  private announcedMissed = new Set<number>();
  private base: Song = SONGS[0]; // gewähltes Lied
  private song: Song = SONGS[0]; // gespieltes Lied (ggf. nur ein Abschnitt)
  private range: { from: number; to: number } | null = null;
  private loopRepeat = true;
  private loopAuto = false;
  private loopTimer = 0;
  private accomp = localStorage.getItem(ACCOMP_KEY) === '1';
  private accUntil = new Map<number, [number, number]>(); // Begleittöne: klingen von … bis (ms)
  private sight: Partial<Record<string, Song>> = {};
  private log = loadLog();
  private trouble = loadJson<Record<string, number[]>>(TROUBLE_KEY); // gemerkte Fehler je Takt, je Lied und Hand
  /** wird bei jedem gespielten Ton aufgerufen (Übungszeit) */
  onActivity: () => void = () => {};
  private playing = false;
  private raf = 0;
  private last = 0;
  private best = loadBest();
  private flashHit = 0;
  private synth = synth;
  private sheet = new SheetView($('songSheet'));
  private sheetMode = localStorage.getItem(SHEET_KEY) === '1';
  private demo = false; // „Anhören“: Lied wird vorgespielt, nichts gewertet
  private sounded = new Set<number>();
  active = false;

  constructor(private kbd: Keyboard) {
    this.fillSongs();
    this.songSel.onchange = () => this.select();
    this.handSel.onchange = () => this.reset();
    this.waitBox.checked = localStorage.getItem(WAIT_KEY) === '1';
    this.waitBox.onchange = () => {
      try {
        localStorage.setItem(WAIT_KEY, this.waitBox.checked ? '1' : '0');
      } catch {
        /* ignorieren */
      }
      this.reset();
    };
    this.tempo.oninput = () => ($('tempoVal').textContent = this.tempo.value);
    $('songStart').onclick = () => {
      if (this.demo) this.reset(); // nach dem Anhören selbst spielen
      if (this.playing) this.pause();
      else this.start();
    };
    $('songSheetBtn').onclick = () => {
      this.sheetMode = !this.sheetMode;
      try {
        localStorage.setItem(SHEET_KEY, this.sheetMode ? '1' : '0');
      } catch {
        /* ignorieren */
      }
      this.applySheetMode();
      this.draw();
    };
    this.applySheetMode();
    $('songListen').onclick = () => (this.demo && this.playing ? this.reset() : this.listen());
    $('songRestart').onclick = () => {
      if (this.base.id.startsWith('sight:')) {
        delete this.sight[this.base.id]; // Blattspiel: neues Stück würfeln
        this.selectId(this.base.id);
      } else this.reset();
      this.start();
    };
    $('songAccomp').onclick = () => {
      this.accomp = !this.accomp;
      store(ACCOMP_KEY, this.accomp ? '1' : '0');
      this.reset();
    };
    this.initLoop();
    window.addEventListener('resize', () => this.active && this.draw());
    // Tipp auf die Notiz blendet sie aus, damit die Noten darunter frei sind
    this.overlay.onclick = (e) => {
      if (!(e.target as HTMLElement).closest('button')) this.overlay.hidden = true;
    };
    this.overlay.title = 'Tippen blendet die Notiz aus';
    this.initOwnForm();
    this.select();
  }

  private initLoop() {
    const dlg = $<HTMLDialogElement>('loopDlg');
    const from = $<HTMLInputElement>('loopFrom');
    const to = $<HTMLInputElement>('loopTo');
    $('songLoop').onclick = () => {
      clearTimeout(this.loopTimer);
      const n = barCount(this.base);
      from.max = to.max = String(n);
      from.value = String(this.range?.from ?? 1);
      to.value = String(this.range?.to ?? Math.min(n, 4));
      $<HTMLInputElement>('loopRepeat').checked = this.loopRepeat;
      $<HTMLInputElement>('loopAuto').checked = this.loopAuto;
      const w = worstRange(this.trouble[this.troubleKey] ?? [], 4, 1);
      $('loopInfo').textContent = `Das Lied hat ${n} Takte.`;
      const wb = $<HTMLButtonElement>('loopWorst');
      wb.hidden = !w;
      if (w) {
        wb.textContent = `Fehlerstelle: Takt ${w.from}${w.to > w.from ? `–${w.to}` : ''}`;
        wb.onclick = () => {
          from.value = String(w.from);
          to.value = String(w.to);
        };
      }
      dlg.showModal();
    };
    $('loopCancel').onclick = () => dlg.close();
    $('loopOff').onclick = () => {
      this.range = null;
      dlg.close();
      this.reset();
    };
    $('loopOk').onclick = () => {
      const n = barCount(this.base);
      const f = Math.max(1, Math.min(n, Math.round(Number(from.value)) || 1));
      const t = Math.max(f, Math.min(n, Math.round(Number(to.value)) || f));
      this.loopRepeat = $<HTMLInputElement>('loopRepeat').checked;
      // ganzes Lied nur als Abschnitt führen, wenn es in Schleife laufen soll
      this.range = f === 1 && t === n && !this.loopRepeat ? null : { from: f, to: t };
      this.loopRepeat = $<HTMLInputElement>('loopRepeat').checked;
      this.loopAuto = $<HTMLInputElement>('loopAuto').checked;
      dlg.close();
      this.reset();
    };
  }

  /** Sterne je Lied/Hand (für die Lernpfade) */
  get bestMap(): Record<string, number> {
    return this.best;
  }

  /** Lied und Hand wählen (Lernpfad). */
  open(id: string, hand: HandChoice) {
    this.selectId(id);
    if ([...this.handSel.options].some((o) => o.value === hand)) {
      this.handSel.value = hand;
      this.reset();
    }
  }

  setFingers(on: boolean) {
    this.sheet.showFingers = on;
    this.sheet.invalidate();
    this.draw();
  }

  /** Liedfortschritt für den Fortschritts-Dialog: alle Lieder mit Ergebnis, zuletzt geübte zuerst. */
  progressRows(): SongRow[] {
    const label = { right: 'rechts', left: 'links', both: 'beide' } as const;
    return this.allSongs()
      .map((s) => {
        const hands = (['right', 'left', 'both'] as const)
          .map((h) => ({
            label: label[h],
            stars: Math.max(this.best[`${s.id}/${h}`] ?? 0, this.best[`${s.id}/${h}/warten`] ?? 0),
            pct: this.best[`${s.id}/${h}%`] ?? null,
          }))
          .filter((h) => h.stars > 0);
        const l = this.log[s.id];
        return { title: s.title, hands, last: l?.last ?? null, count: l?.n ?? 0 };
      })
      .filter((r) => r.hands.length || r.last)
      .sort((a, b) => (b.last ?? '').localeCompare(a.last ?? ''));
  }

  private initOwnForm() {
    const dlg = $<HTMLDialogElement>('ownDlg');
    const f = {
      title: $<HTMLInputElement>('ownTitle'),
      bpm: $<HTMLInputElement>('ownBpm'),
      beats: $<HTMLSelectElement>('ownBeats'),
      right: $<HTMLTextAreaElement>('ownRight'),
      left: $<HTMLTextAreaElement>('ownLeft'),
    };
    let editId: string | undefined;
    const open = (d?: OwnSongDef) => {
      editId = d?.id;
      f.title.value = d?.title ?? '';
      f.bpm.value = String(d?.bpm ?? 80);
      const beats = String(d?.beatsPerBar ?? 4);
      if (![...f.beats.options].some((o) => o.value === beats)) f.beats.add(new Option(d?.meter ?? `${beats} Schläge`, beats));
      f.beats.value = beats;
      f.right.value = d?.right ?? '';
      f.left.value = d?.left ?? '';
      $('ownMsg').textContent = '';
      dlg.showModal();
    };
    $('ownNew').onclick = () => open();
    $('ownEdit').onclick = () => open(loadOwn().find((d) => `own:${d.id}` === this.base.id));
    $('ownCancel').onclick = () => dlg.close();
    $('ownSave').onclick = () => {
      const old = loadOwn().find((x) => x.id === editId);
      const d = {
        // Taktangabe und Tonart (z. B. aus einem MIDI-Import) bleiben erhalten, solange der Takt gleich bleibt
        ...(old && old.beatsPerBar === Number(f.beats.value) ? { meter: old.meter, key: old.key } : {}),
        id: editId,
        title: f.title.value.trim(),
        bpm: Number(f.bpm.value),
        beatsPerBar: Number(f.beats.value),
        right: f.right.value.trim(),
        left: f.left.value.trim(),
      };
      const err = validateDef({ ...d, id: editId ?? 'neu' });
      if (err) {
        $('ownMsg').textContent = err;
        return;
      }
      const saved = upsertOwn(d);
      dlg.close();
      this.selectId(`own:${saved.id}`);
    };
    $('ownDelete').onclick = () => {
      if (!this.base.own || !confirm(`„${this.base.title}“ von diesem Gerät löschen?`)) return;
      deleteOwn(this.base.id.slice(4));
      this.selectId(SONGS[0].id);
    };
  }

  private allSongs(): Song[] {
    return [...SONGS, ...CLASSICS, ...TECHNIQUE_GROUPS.flatMap((g) => g.songs), ...this.sightSongs(), ...loadOwn().map(defToSong)];
  }

  private sightSongs(): Song[] {
    return (Object.keys(SIGHT_KINDS) as SightKind[]).map((k) => (this.sight[`sight:${k}`] ??= sightSong(k)));
  }

  private fillSongs() {
    const lv = { five: 'Fünf-Finger-Lage', octave: 'Oktave', wide: 'Klangraum 2' } as const;
    const opt = (s: Song) => {
      const b = Math.max(...['right', 'left', 'both'].flatMap((h) => [this.best[`${s.id}/${h}`] ?? 0, this.best[`${s.id}/${h}/warten`] ?? 0]));
      const tag = s.classic ? '' : s.own ? (s.twoHands ? 'beide Hände' : 'eine Hand') : s.twoHands ? `${lv[s.level]}, beide Hände` : lv[s.level];
      return `<option value="${s.id}">${esc(s.title)}${tag ? ` (${tag})` : ''}${b ? ' ' + starText(b) : ''}</option>`;
    };
    const own = this.allSongs().filter((s) => s.own);
    this.songSel.innerHTML =
      `<optgroup label="Lieder">${SONGS.map(opt).join('')}</optgroup>` +
      `<optgroup label="Klassik">${CLASSICS.map(opt).join('')}</optgroup>` +
      TECHNIQUE_GROUPS.map((g) => `<optgroup label="${g.label}">${g.songs.map(opt).join('')}</optgroup>`).join('') +
      `<optgroup label="Blattspiel (jedes Mal neu)">${this.sightSongs().map(opt).join('')}</optgroup>` +
      (own.length ? `<optgroup label="Eigene Lieder (nur auf diesem Gerät)">${own.map(opt).join('')}</optgroup>` : '');
    this.songSel.value = this.base.id;
    if (this.songSel.value !== this.base.id) this.songSel.value = SONGS[0].id;
  }

  private get hand(): HandChoice {
    return this.handSel.value as HandChoice;
  }

  private fillHands() {
    const prev = this.handSel.value;
    this.handSel.innerHTML = this.song.twoHands
      ? '<option value="both">Beide Hände</option><option value="right">Nur rechte Hand</option><option value="left">Nur linke Hand</option>'
      : '<option value="right">Rechte Hand</option><option value="left">Linke Hand (Bass)</option>';
    // Auswahl nur übernehmen, wenn die Liedart gleich bleibt; zweihändig startet mit „Beide Hände“
    const keep = this.lastTwoHands === this.song.twoHands && [...this.handSel.options].some((o) => o.value === prev);
    this.handSel.value = keep ? prev : this.song.twoHands ? 'both' : 'right';
    this.lastTwoHands = this.song.twoHands;
  }
  private lastTwoHands: boolean | null = null;

  /** Lied per ID wählen (z. B. nach dem Import). */
  selectId(id: string) {
    this.fillSongs();
    this.songSel.value = id;
    this.select();
  }

  private select() {
    this.base = this.allSongs().find((s) => s.id === this.songSel.value) ?? SONGS[0];
    this.song = this.base;
    this.range = null;
    $('ownDelete').hidden = !this.base.own;
    $('ownEdit').hidden = !this.base.own;
    if (this.base.id.startsWith('sight:') && !this.sheetMode) {
      this.sheetMode = true; // Blattspiel heißt: vom Notenblatt spielen
      this.applySheetMode();
    }
    this.fillHands();
    this.tempo.value = String(this.song.bpm);
    $('tempoVal').textContent = this.tempo.value;
    this.reset();
  }

  reset() {
    this.pause();
    this.demo = false;
    this.sounded.clear();
    this.synth.stopAll();
    this.listenBtn(false);
    this.clearTarget();
    clearTimeout(this.loopTimer);
    this.accUntil.clear();
    this.song = this.range ? sliceSong(this.base, this.range.from, this.range.to) : this.base;
    const loopBtn = $('songLoop');
    loopBtn.setAttribute('aria-pressed', String(!!this.range));
    loopBtn.title = this.range ? `Abschnitt: Takt ${this.range.from}–${this.range.to} (ändern)` : 'Abschnitt üben (Takte wiederholen)';
    const accBtn = $<HTMLButtonElement>('songAccomp');
    accBtn.disabled = !this.accompPossible;
    accBtn.setAttribute('aria-pressed', String(this.accomp && this.accompPossible));
    const notes = autoFinger(notesForHand(this.song, this.hand));
    this.session = this.waitBox.checked ? new SongSession(notes) : new FlowSession(notes);
    this.popups = [];
    this.announcedMissed.clear();
    this.overlay.hidden = false;
    const b = this.best[`${this.song.id}/${this.hand}`];
    const handText = { right: 'Rechte Hand', left: 'Linke Hand', both: 'Beide Hände' }[this.hand];
    this.overlay.innerHTML = `<b>${esc(this.song.title)}</b>${
      this.song.info ? `<span class="small">${esc(this.song.info)}</span>` : ''
    }<span>${handText}${this.range ? ` · Takt ${this.range.from}–${this.range.to}${this.loopRepeat ? ' in Schleife' : ''}` : ''} · ${this.session.total} Töne · ${this.song.meter ?? `${this.song.beatsPerBar}/4`}${
      b ? ` · Bestes: ${starText(b)}` : ''
    }</span><span class="small">${
      this.waitBox.checked
        ? 'Tippe „Start“ oder spiel den ersten Ton. Jeder Balken wartet an der Klaviatur, bis du die Taste spielst.'
        : 'Tippe „Start“. Das Lied läuft durch – spiel jeden Ton, wenn sein Balken die Klaviatur erreicht.'
    } „▶“ spielt es dir erst vor.${
      this.song.twoHands ? ' Blau = rechte Hand, lila = linke Hand.' : ''
    }${this.accompOn ? ' Die andere Hand spielt als Begleitung mit (am besten mit Kopfhörer).' : ''}</span>`;
    this.updateStatus();
    this.draw();
  }

  private get accompPossible() {
    return this.song.twoHands && this.hand !== 'both';
  }
  private get accompOn() {
    return this.accomp && this.accompPossible;
  }

  /** Begleitung: die Töne der anderen Hand kurz vor ihrem Beginn einplanen. */
  private accompStep() {
    const s = this.session!;
    const spb = 60 / this.bpm;
    const look = 0.12 / spb;
    s.notes.forEach((n, i) => {
      if (n.required || this.sounded.has(i) || n.start > s.pos + look) return;
      this.sounded.add(i);
      if (n.start + n.dur < s.pos) return;
      const delay = Math.max(0, (n.start - s.pos) * spb);
      this.synth.note(n.midi, this.synth.now + delay, n.dur * spb * 0.95, 0.5);
      const t0 = performance.now() + delay * 1000;
      this.accUntil.set(n.midi, [t0, t0 + n.dur * spb * 1000 + 350]);
    });
  }

  show() {
    this.active = true;
    requestAnimationFrame(() => this.draw());
  }

  hide() {
    this.active = false;
    this.pause();
    clearTimeout(this.loopTimer);
    this.clearTarget();
  }

  private applySheetMode() {
    const b = $('songSheetBtn');
    b.setAttribute('aria-pressed', String(this.sheetMode));
    b.title = this.sheetMode ? 'Fallende Balken statt Notenblatt' : 'Notenblatt statt Balken';
    $('songSheet').hidden = !this.sheetMode;
    this.canvas.parentElement!.classList.toggle('sheet-mode', this.sheetMode);
    this.sheet.invalidate();
  }

  private listenBtn(on: boolean) {
    const b = $('songListen');
    b.textContent = on ? '■\uFE0E' : '▶\uFE0E'; // Textform, kein buntes Emoji
    b.title = on ? 'Vorspielen beenden' : 'Anhören (Lied vorspielen)';
    b.setAttribute('aria-label', on ? 'Stopp' : 'Anhören');
  }

  /** Lied mit Klavierklang vorspielen; alle Töne beider Hände klingen, die Balken laufen mit. */
  private listen() {
    this.reset();
    this.synth.ensure(); // AudioContext im Tipp-Ereignis anlegen (sonst stumm)
    this.session = new FlowSession(autoFinger(notesForHand(this.song, this.hand)), 2);
    this.demo = true;
    this.listenBtn(true);
    this.updateStatus();
    this.start();
  }

  /** Demo: Töne kurz vor ihrem Beginn auf der Audio-Uhr einplanen, Tasten aufleuchten lassen. */
  private demoStep() {
    const s = this.session!;
    const spb = 60 / this.bpm;
    const look = 0.12 / spb; // 120 ms im Voraus planen
    s.notes.forEach((n, i) => {
      if (this.sounded.has(i) || n.start > s.pos + look) return;
      this.sounded.add(i);
      const delay = Math.max(0, (n.start - s.pos) * spb);
      if (n.start + n.dur >= s.pos) this.synth.note(n.midi, this.synth.now + delay, n.dur * spb * 0.95, n.required ? 1 : 0.6);
      setTimeout(() => this.demo && this.kbd.flash(n.midi, 'played', Math.max(150, n.dur * spb * 900)), delay * 1000);
      if (n.required && s instanceof FlowSession) s.results.set(i, { grade: 'perfect', errMs: 0 });
    });
  }

  private start() {
    clearTimeout(this.loopTimer);
    if (this.accompOn) this.synth.ensure(); // AudioContext im Tipp-Ereignis anlegen
    if (this.demo && this.session?.finished) return this.listen();
    if (!this.session || this.session.finished) this.reset();
    this.overlay.hidden = true;
    this.playing = true;
    $('songStart').textContent = 'Pause';
    this.last = performance.now();
    this.clock = { t: this.last, pos: this.session!.pos };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.loop);
  }

  private pause() {
    this.playing = false;
    if (this.demo || this.accompOn) this.synth.stopAll();
    cancelAnimationFrame(this.raf);
    $('songStart').textContent = 'Start';
  }

  private loop = (now: number) => {
    if (!this.playing || !this.session) return;
    const dt = Math.min(0.1, (now - this.last) / 1000); // nach Hänger nicht springen
    this.last = now;
    const before = this.session.pos;
    this.session.advance(dt, this.bpm);
    if (this.session.pos !== before) noteActivity(); // laufendes Lied hält den Bildschirm an (nicht, wenn es auf einen Ton wartet)
    this.clock = { t: now, pos: this.session.pos };
    if (this.demo) {
      this.demoStep();
      this.draw();
      if (this.session.finished) return this.finishDemo();
      this.raf = requestAnimationFrame(this.loop);
      return;
    }
    if (this.accompOn) this.accompStep();
    if (this.session instanceof FlowSession) {
      for (const [i, r] of this.session.results) {
        if (r.grade === 'missed' && !this.announcedMissed.has(i)) {
          this.announcedMissed.add(i);
          this.popup(this.session.notes[i].midi, GRADE_TEXT.missed, GRADE_COLOR.missed);
        }
      }
      this.updateStatus();
    }
    this.updateTarget();
    this.draw();
    if (this.session.finished) return this.finish();
    this.raf = requestAnimationFrame(this.loop);
  };

  private get bpm() {
    return Number(this.tempo.value);
  }

  /** Liedposition zu einem Zeitpunkt (performance.now()-Zeit) */
  private posAt(t: number) {
    return this.clock.pos + ((t - this.clock.t) / 1000) * (this.bpm / 60);
  }

  private popup(midi: number, text: string, colorVar: string) {
    this.popups.push({ midi, text, color: colorVar, t0: performance.now() });
    if (this.popups.length > 12) this.popups.shift();
  }

  private targets: number[] = [];
  private clearTarget() {
    for (const m of this.targets) this.kbd.unmark(m, 'target');
    this.targets = [];
  }
  private updateTarget() {
    // Tasten zeigen, sobald der Schritt die Klaviatur erreicht hat
    // Wartemodus: sobald der Schritt unten ankommt; Durchlauf: solange der Ton im Zeitfenster liegt
    const s = this.session;
    const want = s && (s instanceof FlowSession || s.waiting) ? s.currentNotes.map((n) => n.midi) : [];
    if (want.join() === this.targets.join()) return;
    this.clearTarget();
    want.forEach((m) => this.kbd.mark(m, 'target'));
    this.targets = want;
  }

  /** Gespielter Ton (Mikrofon oder Bildschirmtaste); t = Anschlagzeit (performance.now()-Zeit). */
  onPlayed(midi: number, t: number = performance.now(), fromMic = false) {
    if (!this.session || this.demo) return; // beim Vorspielen nicht werten (Mikrofon hört den Lautsprecher)
    if (fromMic && this.accompOn) {
      // das Mikrofon hört auch die Begleitung aus dem Lautsprecher: deren Töne nicht als gespielt werten
      const a = this.accUntil.get(midi);
      const now = performance.now();
      if (a && now >= a[0] && now <= a[1] && !this.session.currentNotes.some((n) => n.midi === midi)) return;
    }
    if (this.playing || !(this.session instanceof FlowSession)) this.onActivity();
    if (this.session instanceof FlowSession) {
      if (!this.playing) return; // im Durchlauf startet nur „Start“ das Lied
      const r = this.session.play(midi, this.posAt(t), this.bpm);
      if (r.result === 'miss') {
        this.kbd.flash(midi, 'wrong');
        this.popup(midi, 'Daneben', GRADE_COLOR.wrong);
      } else if (r.result === 'hit') {
        this.kbd.flash(midi, 'correct', 250);
        this.flashHit = performance.now();
        const late = r.grade === 'early' || r.grade === 'late' ? ` ${r.errMs! > 0 ? '+' : ''}${r.errMs} ms` : '';
        this.popup(midi, GRADE_TEXT[r.grade!] + late, GRADE_COLOR[r.grade!]);
      }
      this.updateTarget();
      this.updateStatus();
      return;
    }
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

  private finishDemo() {
    this.pause();
    this.demo = false;
    this.listenBtn(false);
    this.overlay.hidden = false;
    this.overlay.innerHTML = `<b>${esc(this.song.title)}</b><span>Angehört.</span><span class="small">„▶“ spielt es noch einmal, „Neu“ startet dein eigenes Spiel.</span>`;
    this.session = null;
    this.draw();
  }

  private finish() {
    const ses = this.session!;
    this.pause();
    this.clearTarget();
    const stars = ses.stars();
    const flow = ses instanceof FlowSession;
    const key = `${this.song.id}/${this.hand}${flow ? '' : '/warten'}`;
    const prev = this.best[key] ?? 0;
    this.log[this.base.id] = { last: dayKey(new Date()), n: (this.log[this.base.id]?.n ?? 0) + 1 };
    store(LOG_KEY, JSON.stringify(this.log));
    const full = !this.range || (this.range.from === 1 && this.range.to === barCount(this.base));
    let worst: ReturnType<typeof worstRange> = null;
    if (full) {
      // Fehlerstellen dieses Durchgangs merken (ältere verblassen)
      const errs = barErrors(ses, this.song.beatsPerBar);
      this.trouble[this.troubleKey] = blendErrors(this.trouble[this.troubleKey], errs);
      store(TROUBLE_KEY, JSON.stringify(this.trouble));
      worst = worstRange(errs, 4, 1);
    }
    if (this.range && !full) return this.finishRange(ses);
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
    if (ses instanceof FlowSession) {
      const pctKey = `${key}%`;
      const pct = ses.score();
      const prevPct = this.best[pctKey] ?? -1;
      if (pct > prevPct) {
        this.best[pctKey] = pct;
        try {
          localStorage.setItem(BEST_KEY, JSON.stringify(this.best));
        } catch {
          /* ignorieren */
        }
      }
      const mean = ses.meanErrMs();
      const meanText =
        mean === null ? '' : Math.abs(mean) < 40 ? 'Im Mittel genau im Takt.' : `Im Mittel ${Math.abs(mean)} ms zu ${mean > 0 ? 'spät' : 'früh'}.`;
      this.overlay.innerHTML = `<b>Exaktheit ${pct} %</b><span class="stars">${starText(stars)}</span>
        <span>Perfekt ${ses.count('perfect')} · Gut ${ses.count('good')} · Früh/Spät ${ses.count('early') + ses.count('late')} · Verpasst ${ses.count('missed')} · Daneben ${ses.wrong}</span>
        <span>${meanText}${pct > prevPct && prevPct >= 0 ? ' · Neuer Bestwert!' : prevPct >= 0 ? ` · Bestwert ${Math.max(prevPct, pct)} %` : ''}</span>
        ${this.troubleButton(worst)}
        <span class="small">„Neu“ spielt das Lied noch einmal. Meldet die Auswertung mit Mikrofon immer „zu spät“, unter ⚙︎ die Mikrofon-Verzögerung erhöhen.</span>`;
      this.bindTrouble(worst);
      this.draw();
      this.loopWhole();
      return;
    }
    this.overlay.innerHTML = `<b>Geschafft!</b><span class="stars">${starText(stars)}</span><span>${
      ses.misses === 0 ? 'Ohne Fehler!' : `${ses.misses} Fehler`
    }${stars > prev && prev > 0 ? ' · Neuer Bestwert!' : ''}</span>${this.troubleButton(worst)}<span class="small">„Neu“ spielt das Lied noch einmal.</span>`;
    this.bindTrouble(worst);
    this.draw();
    this.loopWhole();
  }

  private get troubleKey() {
    return `${this.base.id}/${this.hand}`;
  }

  /** Knopf im Ergebnis: die schwierigste Stelle gleich als Schleife üben. */
  private troubleButton(w: ReturnType<typeof worstRange>): string {
    if (!w) return '';
    const n = Math.round(w.errors);
    return `<button id="troubleBtn" class="primary">Takt ${w.from}${w.to > w.from ? `–${w.to}` : ''} üben (${n} Fehler)</button>`;
  }
  private bindTrouble(w: ReturnType<typeof worstRange>) {
    const b = document.getElementById('troubleBtn');
    if (!b || !w) return;
    b.onclick = () => {
      clearTimeout(this.loopTimer);
      this.range = { from: w.from, to: w.to };
      this.loopRepeat = true;
      this.reset();
    };
  }

  /** Ganzes Lied in Schleife: nach dem Ergebnis von vorn. */
  private loopWhole() {
    if (!this.range || !this.loopRepeat) return;
    this.loopTimer = window.setTimeout(() => {
      this.reset();
      this.start();
    }, 4000);
  }

  /** Abschnitt fertig: kurz das Ergebnis zeigen, in der Schleife von vorn (ggf. etwas schneller). */
  private finishRange(ses: SongSession | FlowSession) {
    const flow = ses instanceof FlowSession;
    const clean = flow ? ses.score() >= 90 : ses.misses === 0;
    const result = flow ? `Exaktheit ${ses.score()} %` : ses.misses === 0 ? 'Ohne Fehler!' : `${ses.misses} Fehler`;
    let faster = '';
    if (this.loopAuto && clean && this.bpm < Number(this.tempo.max)) {
      this.tempo.value = String(Math.min(Number(this.tempo.max), this.bpm + 5));
      $('tempoVal').textContent = this.tempo.value;
      faster = ` · Tempo jetzt ${this.tempo.value}`;
    }
    const r = this.range!;
    this.overlay.hidden = false;
    this.overlay.innerHTML = `<b>Takt ${r.from}–${r.to}: ${result}</b><span>${clean ? 'Sauber!' : 'Gleich nochmal.'}${faster}</span><span class="small">${
      this.loopRepeat ? 'Es geht gleich von vorn los – „⟲“ ändert oder beendet die Schleife.' : '„Neu“ spielt den Abschnitt noch einmal, „⟲“ ändert ihn.'
    }</span>`;
    this.draw();
    if (this.loopRepeat) {
      this.loopTimer = window.setTimeout(() => {
        this.reset();
        this.start();
      }, 1500);
    }
  }

  private updateStatus() {
    const s = this.session;
    if (!s) return;
    if (this.demo) {
      this.status.textContent = 'Vorspielen …';
      return;
    }
    this.status.title = s instanceof FlowSession ? 'Exaktheit · gespielte Töne' : '';
    this.status.textContent =
      s instanceof FlowSession
        ? `${s.scoreSoFar()} % · ${s.progress}/${s.total}`
        : `Ton ${Math.min(s.progress + 1, s.total)}/${s.total} · Fehler ${s.misses}`;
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
      if (m % 12 !== 0 || this.sheetMode) continue;
      const r = this.kbd.keyRect(m);
      if (r) ctx.fillRect(r.left - box.left, 0, 1, H);
    }

    const s = this.session;
    if (!s) return;
    const ppb = H / BEATS_VISIBLE;
    const now = performance.now();
    if (this.sheetMode) {
      this.sheet.render(this.song, s.notes, `${this.song.id}/${this.hand}/${s.notes.length}`);
      this.sheet.update(s);
    }
    (this.sheetMode ? [] : s.notes).forEach((n, i) => {
      const bottom = H - (n.start - s.pos) * ppb;
      const top = bottom - n.dur * ppb + 3;
      if (top > H || bottom < 0) return;
      const r = this.kbd.keyRect(n.midi);
      if (!r) return;
      const black = [1, 3, 6, 8, 10].includes(n.midi % 12);
      const x = r.left - box.left + 2;
      const w = r.width - 4;
      const isCur = s.isCurrent(i);
      const done = n.required ? s.isDone(i) : n.start <= s.pos;
      const handCol = n.hand === 'left' ? col('--lh') : col('--accent');
      const missed = s instanceof FlowSession && s.isMissed(i);
      const fill = missed ? col('--err') : done && n.required ? col('--ok') : handCol;
      ctx.globalAlpha = !n.required ? 0.25 : done ? 0.5 : isCur ? 1 : 0.75;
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
    // Bewertungen über der Klaviatur
    this.popups = this.popups.filter((p) => now - p.t0 < 900);
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px system-ui, sans-serif';
    for (const p of this.popups) {
      const r = this.kbd.keyRect(p.midi);
      if (!r) continue;
      const age = (now - p.t0) / 900;
      const cx = r.left - box.left + r.width / 2;
      const cy = H - 46 - age * 36;
      const tw = ctx.measureText(p.text).width + 14;
      ctx.globalAlpha = Math.min(1, 1.6 * (1 - age));
      ctx.fillStyle = col('--card');
      roundRect(ctx, cx - tw / 2, cy - 15, tw, 22, 11);
      ctx.fill();
      ctx.strokeStyle = col(p.color);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = col(p.color);
      ctx.fillText(p.text, cx, cy + 1);
    }
    ctx.globalAlpha = 1;
    // Trefferlinie
    const glow = Math.max(0, 1 - (now - this.flashHit) / 300);
    ctx.fillStyle = glow ? col('--ok') : col('--muted');
    ctx.globalAlpha = 0.4 + 0.6 * glow;
    ctx.fillRect(0, H - 2, W, 2);
    ctx.globalAlpha = 1;
  }
}

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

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
