// Oberfläche: verbindet Übung, Bildschirmklaviatur, Mikrofon/Tracker und Kalibrierung.
import './style.css';
import { Microphone } from './audio/mic';
import { OnsetTracker, type TrackerEvent } from './audio/tracker';
import type { Frame } from './audio/analyze';
import {
  type Level,
  type Mode,
  type Task,
  type Verdict,
  VERDICT_TEXT,
  fingerFor,
  freqToNote,
  germanName,
  judge,
  nextTask,
} from './notes';
import { loadSettings, resetCalibration, saveSettings } from './settings';
import { Keyboard } from './ui/keyboard';
import { fontsReady, renderNote } from './ui/staff';
import { CalibrationWizard } from './ui/calibration-wizard';
import { SongView } from './ui/song-view';
import { synth } from './audio/synth';
import { midiToSong, parseMidi } from './midi-import';
import { setKeepAwake, wakeLockSupported } from './ui/wakelock';
import { decodeDef, exportOwn, importOwn, loadOwn, upsertOwn, validateDef } from './own-songs';
import { applyTheme, effectiveTheme, onSystemThemeChange } from './ui/theme';
import { fullscreenSupported, isFullscreen, onFullscreenChange, toggleFullscreen } from './ui/fullscreen';
import type { ThemePref } from './settings';
import { bestDay, dayKey, emptyStats, loadStats, recordAttempt, recordKey, saveStats } from './stats';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let settings = loadSettings();
const mic = new Microphone();
const tracker = new OnsetTracker({ threshold: settings.threshold });
const keyboard = new Keyboard($('kbd'));

let task: Task = nextTask(settings.mode, settings.level);
let phase: 'asking' | 'feedback' | 'advancing' = 'asking';
let stats = loadStats();
let missedThisTask = false; // Fehlversuch bei der aktuellen Aufgabe -> zählt nicht für die Serie
let advanceTimer = 0;
let prevSolved: number | null = null; // zuletzt richtig gespielte Taste (klingt evtl. noch nach)
let taskShownAt = 0;
const NEXT_DELAY_MS = 350; // Pause nach „Richtig“ bis zur nächsten Note
const NEXT_DELAY_REVEAL_MS = 650;
let muteUntil = 0; // solange hört das Mikrofon den eigenen Rückmelde-Ton – nicht werten

// ---------- Übung ----------

function showTask() {
  clearTimeout(advanceTimer);
  phase = 'asking';
  missedThisTask = false;
  renderNote($('staff'), task.clef, task.midi, settings.showNames ? germanName(task.midi) : undefined);
  keyboard.clear();
  $('verdict').textContent = '';
  $('verdict').className = 'verdict';
  $('details').innerHTML = '';
  $('hint').textContent = '';
  tracker.reset(); // ein noch klingender Ton darf die neue Aufgabe nicht beantworten
}

function newTask() {
  taskShownAt = performance.now();
  task = nextTask(settings.mode, settings.level, task);
  showTask();
}

function answer(played: number | null, freq?: number) {
  if (phase === 'advancing') return;
  const v: Verdict = judge(task.midi, played);
  phase = 'feedback';
  const r = recordAttempt(stats, currentKey(), v, !missedThisTask, dayKey(new Date()));
  stats = r.stats;
  saveStats(stats);
  if (v === 'wrong-note' || v === 'wrong-octave') missedThisTask = true;
  renderStats(r.newRecord);
  const el = $('verdict');
  el.textContent = VERDICT_TEXT[v];
  el.className = `verdict ${v}${r.newRecord ? ' record' : ''}`;

  const rows: [string, string][] = [['Gesucht', germanName(task.midi)]];
  if (played !== null) {
    const extra = freq ? ` (${freq.toFixed(1)} Hz)` : '';
    rows.push(['Erkannt', germanName(played) + extra]);
  }
  const finger = settings.level === 'five' ? fingerFor(task.clef, task.midi) : null;
  if (finger) rows.push(['Finger', finger]);
  $('details').innerHTML = rows.map(([k, val]) => `<dt>${k}</dt><dd>${val}</dd>`).join('');

  if (settings.feedbackSound && (v === 'correct' || v === 'wrong-note' || v === 'wrong-octave')) {
    synth.feedback(v === 'correct' ? 'ok' : 'bad');
    muteUntil = performance.now() + 500;
  }
  keyboard.clear();
  keyboard.mark(task.midi, v === 'correct' ? 'correct' : 'target');
  if (played !== null && played !== task.midi) keyboard.mark(played, 'wrong');
  keyboard.reveal(task.midi);

  if (v === 'correct') {
    // Name nach dem Treffer einblenden (falls die Namenshilfe aus ist)
    if (!settings.showNames) renderNote($('staff'), task.clef, task.midi, germanName(task.midi));
    $('hint').textContent = '';
    prevSolved = task.midi;
    phase = 'advancing';
    // zügig weiter; ohne Namenshilfe etwas länger, damit der eingeblendete Name lesbar ist
    advanceTimer = window.setTimeout(newTask, settings.showNames ? NEXT_DELAY_MS : NEXT_DELAY_REVEAL_MS);
  } else if (v === 'unclear') {
    $('hint').textContent = 'Nicht gewertet. Nochmal einzeln und ohne Pedal anschlagen.';
  } else {
    $('hint').textContent = 'Versuch es nochmal oder tipp „Nächste Note“.';
  }
}

keyboard.onKey((m) => (songView.active ? songView.onPlayed(m) : answer(m)));

// ---------- Spielstand ----------

const currentKey = () => recordKey(settings.level, settings.mode, settings.showNames);

function renderStats(celebrate = false) {
  $('statStreak').textContent = String(stats.streak);
  $('statBest').textContent = String(stats.best[currentKey()] ?? 0);
  $('statToday').textContent = String(stats.days[dayKey(new Date())] ?? 0);
  $('tileStreak').classList.toggle('hot', stats.streak >= 5);
  const best = $('tileBest');
  best.classList.remove('record');
  if (celebrate) {
    void best.offsetWidth; // Animation neu starten
    best.classList.add('record');
  }
}

/** Stufe, Schlüssel oder Namenshilfe gewechselt: neue Rekordkategorie, Serie beginnt neu. */
function resetStreak() {
  stats = { ...stats, streak: 0 };
  renderStats();
}

const soundBoxes = [$<HTMLInputElement>('soundBox'), $<HTMLInputElement>('setSound')];
const applySound = () => soundBoxes.forEach((b) => (b.checked = settings.feedbackSound));
soundBoxes.forEach(
  (b) =>
    (b.onchange = () => {
      settings.feedbackSound = b.checked;
      saveSettings(settings);
      applySound();
      if (settings.feedbackSound) synth.feedback('ok'); // Hörprobe
    }),
);
applySound();
// AudioContext beim ersten Tippen freischalten, damit der Ton auch nach einer Mikrofon-Antwort klingt
document.addEventListener('pointerdown', () => settings.feedbackSound && synth.ensure(), { once: false });

const fullBox = $<HTMLInputElement>('setFullKbd');
const applyKeyboardRange = () => (settings.fullKeyboard ? keyboard.setRange(21, 108) : keyboard.setRange(36, 88));
fullBox.checked = settings.fullKeyboard;
fullBox.onchange = () => {
  settings.fullKeyboard = fullBox.checked;
  saveSettings(settings);
  applyKeyboardRange();
  if (songView.active) songView.reset();
  else showTask();
};
applyKeyboardRange();

const awakeBox = $<HTMLInputElement>('setAwake');
awakeBox.checked = settings.keepAwake;
$('awakeNote').textContent = wakeLockSupported() ? '' : '(von diesem Browser nicht unterstützt)';
awakeBox.onchange = () => {
  settings.keepAwake = awakeBox.checked;
  saveSettings(settings);
  setKeepAwake(settings.keepAwake);
};
setKeepAwake(settings.keepAwake);

const namesBox = $<HTMLInputElement>('showNames');
namesBox.onchange = () => {
  settings.showNames = namesBox.checked;
  saveSettings(settings);
  resetStreak();
  showTask();
};
$('skip').onclick = newTask;

function setMode(m: Mode) {
  settings.mode = m;
  saveSettings(settings);
  resetStreak();
  document.querySelectorAll<HTMLButtonElement>('.modes button').forEach((b) => {
    b.setAttribute('aria-checked', String(b.dataset.mode === m));
  });
  newTask();
}
document.querySelectorAll<HTMLButtonElement>('.modes button').forEach((b) => {
  b.onclick = () => setMode(b.dataset.mode as Mode);
});

const levelSel = $<HTMLSelectElement>('level');
levelSel.onchange = () => {
  settings.level = levelSel.value as Level;
  saveSettings(settings);
  resetStreak();
  newTask();
};

// ---------- Mikrofon ----------

const micBtn = $<HTMLButtonElement>('mic');

async function startMic(): Promise<boolean> {
  try {
    micBtn.disabled = true;
    await mic.start();
    tracker.reset();
    return true;
  } catch (e) {
    const err = e as Error;
    const why =
      err.name === 'NotAllowedError'
        ? 'Zugriff verweigert. Mikrofon in den Website-Einstellungen des Browsers erlauben.'
        : err.message || String(err);
    alert(`Mikrofon konnte nicht gestartet werden.\n${why}`);
    return false;
  } finally {
    micBtn.disabled = false;
    updateMicUi();
  }
}

async function stopMic() {
  await mic.stop();
  updateMicUi();
}

function updateMicUi() {
  micBtn.textContent = mic.running ? 'Stopp' : 'Mikrofon starten';
  micBtn.classList.toggle('live', mic.running);
  if (!mic.running) {
    $('dbgState').textContent = 'Mikrofon aus';
    $('dbgHz').textContent = '– Hz';
    $('dbgNote').textContent = '–';
    $('meterFill').style.width = '0';
  }
  if (phase === 'asking' && !songView.active) showTask();
}

micBtn.onclick = () => (mic.running ? stopMic() : startMic());

// Im Hintergrund Mikrofon freigeben
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mic.running) stopMic();
});

// Pegelanzeige: -80..0 dBFS
const dbPct = (x: number) => Math.max(0, Math.min(100, ((20 * Math.log10(Math.max(x, 1e-6)) + 80) / 80) * 100));
function updateThresholdMarker() {
  $('meterTh').style.left = `${dbPct(tracker.opts.threshold)}%`;
}

let lastDbg = 0;
let collecting = false;
function onFrame(f: Frame) {
  if (wizard.active) wizard.onFrame(f);
  for (const e of tracker.push(f)) onTrackerEvent(e);
  if (!settings.showDebug || f.t - lastDbg < 80) return;
  lastDbg = f.t;
  $('meterFill').style.width = `${dbPct(f.rms)}%`;
  $('meterFill').classList.toggle('above', f.rms >= tracker.opts.threshold);
  if (f.freq && f.rms >= tracker.opts.threshold && f.clarity >= tracker.opts.minClarity) {
    const n = freqToNote(f.freq, settings.a4);
    $('dbgHz').textContent = `${f.freq.toFixed(1)} Hz`;
    $('dbgNote').textContent = `${germanName(n.midi)} ${n.cents >= 0 ? '+' : ''}${n.cents} ct`;
  } else {
    $('dbgHz').textContent = '– Hz';
    $('dbgNote').textContent = '–';
  }
  $('dbgState').textContent = collecting ? 'Anschlag …' : 'bereit';
}
mic.onFrame(onFrame);

function onTrackerEvent(e: TrackerEvent) {
  collecting = e.type === 'onset';
  if (wizard.active) return wizard.onEvent(e);
  if (e.type === 'onset') return;
  if (songView.active) {
    // im Liedmodus zählen nur eindeutig erkannte Töne; unklare werden ignoriert
    // Zeitpunkt des Anschlags (nicht der Erkennung), abzüglich der Mikrofon-Verzögerung des Geräts
    if (e.type === 'note') songView.onPlayed(freqToNote(e.freq, settings.a4).midi, e.onsetT - settings.micLatencyMs);
    return;
  }
  if (performance.now() < muteUntil) return; // eigener Rückmelde-Ton
  // Nachklang der vorigen, richtig gespielten Taste: nicht werten, auf den nächsten Anschlag warten
  if (e.type === 'unclear') {
    if (prevSolved !== null && performance.now() - taskShownAt < 1500) return;
    return answer(null);
  }
  const n = freqToNote(e.freq, settings.a4);
  if (phase !== 'advancing' && n.midi === prevSolved && n.midi !== task.midi) {
    $('hint').textContent = `${germanName(n.midi)} klingt noch nach – nicht gewertet.`;
    return;
  }
  answer(n.midi, e.freq);
}

// ---------- Einstellungen & Kalibrierung ----------

const dlg = $<HTMLDialogElement>('settings');
function renderSettings() {
  $('setA4').textContent = `${settings.a4.toFixed(1)} Hz${settings.calibratedAt ? '' : ' (Standard)'}`;
  $('setTh').textContent = `${(20 * Math.log10(settings.threshold)).toFixed(0)} dBFS${settings.calibratedAt ? '' : ' (Standard)'}`;
  $('setDate').textContent = settings.calibratedAt ? new Date(settings.calibratedAt).toLocaleString('de-DE') : 'nein';
  $<HTMLInputElement>('setDebug').checked = settings.showDebug;
  $<HTMLSelectElement>('setTheme').value = settings.theme;
  $('setTotal').textContent = String(stats.total);
  $<HTMLInputElement>('setLatency').value = String(settings.micLatencyMs);
  $('setBestDay').textContent = String(bestDay(stats));
  $('debug').hidden = !settings.showDebug;
}
$('settingsBtn').onclick = () => {
  renderSettings();
  dlg.showModal();
};
$('setClose').onclick = () => dlg.close();
$<HTMLInputElement>('setDebug').onchange = (e) => {
  settings.showDebug = (e.target as HTMLInputElement).checked;
  saveSettings(settings);
  renderSettings();
};
// ---------- Darstellung & Vollbild ----------

function setTheme(t: ThemePref) {
  settings.theme = t;
  saveSettings(settings);
  applyTheme(t);
}
$<HTMLSelectElement>('setTheme').onchange = (e) => setTheme((e.target as HTMLSelectElement).value as ThemePref);
// Schnellumschalter: wechselt fest zwischen Hell und Dunkel
$('themeBtn').onclick = () => setTheme(effectiveTheme(settings.theme) === 'dark' ? 'light' : 'dark');
onSystemThemeChange(() => applyTheme(settings.theme));

const fsBtn = $<HTMLButtonElement>('fsBtn');
function updateFsUi() {
  const on = isFullscreen();
  fsBtn.textContent = on ? '✕' : '⛶';
  fsBtn.title = on ? 'Vollbild beenden' : 'Vollbild';
  fsBtn.setAttribute('aria-label', fsBtn.title);
}
fsBtn.hidden = !fullscreenSupported();
fsBtn.onclick = () => toggleFullscreen();
onFullscreenChange(updateFsUi);

$<HTMLInputElement>('setLatency').onchange = (e) => {
  const v = Number((e.target as HTMLInputElement).value);
  settings.micLatencyMs = Math.max(0, Math.min(400, Number.isFinite(v) ? v : 60));
  saveSettings(settings);
};
$('ownExport').onclick = () => {
  const list = loadOwn();
  if (!list.length) {
    $('ownIoMsg').textContent = 'Noch keine eigenen Lieder auf diesem Gerät.';
    return;
  }
  const url = URL.createObjectURL(new Blob([exportOwn(list)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `klavier-lieder-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  $('ownIoMsg').textContent = `${list.length} Lied(er) gesichert – die Datei liegt unter „Downloads“.`;
};
$('ownImport').onclick = () => $<HTMLInputElement>('ownFile').click();
$<HTMLInputElement>('ownFile').onchange = async (ev) => {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 4));
  if (String.fromCharCode(...head) === 'MThd') {
    try {
      const title = file.name.replace(/\.(mid|midi)$/i, '').replace(/[_-]+/g, ' ').trim() || 'MIDI-Lied';
      const { def, notes } = midiToSong(parseMidi(buf), title);
      const err = validateDef({ ...def, id: 'neu' });
      if (err) throw new Error(err);
      const saved = upsertOwn(def);
      $('ownIoMsg').textContent = `Geladen: ${saved.title}. ${notes.join(' ')}`;
      setView('songs');
      songView.selectId(`own:${saved.id}`);
    } catch (e) {
      $('ownIoMsg').textContent = `MIDI-Datei konnte nicht gelesen werden: ${(e as Error).message}`;
    }
    return;
  }
  const { added, errors } = importOwn(new TextDecoder().decode(buf));
  $('ownIoMsg').textContent =
    (added.length ? `Geladen: ${added.map((d) => d.title).join(', ')}. ` : '') + (errors.length ? `Probleme: ${errors.join(' · ')}` : '');
  if (added.length) {
    setView('songs');
    songView.selectId(`own:${added[0].id}`);
  }
};
$('statsReset').onclick = () => {
  if (!confirm('Alle Rekorde und Zähler löschen?')) return;
  stats = emptyStats();
  saveStats(stats);
  renderStats();
  renderSettings();
};
$('calReset').onclick = () => {
  if (!confirm('Kalibrierung verwerfen und auf A4 = 440 Hz zurücksetzen?')) return;
  settings = resetCalibration(settings);
  saveSettings(settings);
  tracker.setThreshold(settings.threshold);
  updateThresholdMarker();
  renderSettings();
};

const wizard = new CalibrationWizard({
  ensureMic: async () => mic.running || (await startMic()),
  setThreshold: (th) => {
    tracker.setThreshold(th);
    tracker.reset();
    updateThresholdMarker();
  },
  save: (a4, threshold) => {
    settings = { ...settings, a4, threshold, calibratedAt: new Date().toISOString() };
    saveSettings(settings);
  },
  close: () => {
    tracker.setThreshold(settings.threshold); // ggf. verworfene Schwelle zurücknehmen
    tracker.reset();
    updateThresholdMarker();
    renderSettings();
    showTask();
  },
});
$('calStart').onclick = () => {
  dlg.close();
  wizard.open();
};

// ---------- Ansicht: Notenlesen / Lieder ----------

const songView = new SongView(keyboard);

function setView(v: 'read' | 'songs') {
  settings.view = v;
  saveSettings(settings);
  document.body.classList.toggle('view-songs', v === 'songs');
  $('songView').hidden = v !== 'songs';
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) =>
    b.setAttribute('aria-selected', String(b.dataset.view === v)),
  );
  keyboard.clear();
  if (v === 'songs') {
    songView.show();
    songView.reset();
  } else {
    songView.hide();
    showTask();
  }
}
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => {
  b.onclick = () => setView(b.dataset.view as 'read' | 'songs');
});

// ---------- Start ----------

(async () => {
  applyTheme(settings.theme);
  levelSel.value = settings.level;
  namesBox.checked = settings.showNames;
  renderStats();
  updateFsUi();
  renderSettings();
  updateThresholdMarker();
  await fontsReady();
  setMode(settings.mode);
  setView(settings.view);
  importFromLink();
})();

/** #lied=… im Link: Lied lokal speichern und öffnen. Der Teil nach # verlässt das Gerät nie. */
function importFromLink() {
  const m = /[#&]lied=([A-Za-z0-9_-]+)/.exec(location.hash);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const d = decodeDef(m[1]);
    const err = validateDef({ ...d, id: 'neu' });
    if (err) throw new Error(err);
    const saved = upsertOwn(d);
    setView('songs');
    songView.selectId(`own:${saved.id}`);
  } catch (e) {
    alert(`Lied aus dem Link konnte nicht geladen werden: ${(e as Error).message}`);
  }
}
