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
import { applyTheme, effectiveTheme, onSystemThemeChange } from './ui/theme';
import { fullscreenSupported, isFullscreen, onFullscreenChange, toggleFullscreen } from './ui/fullscreen';
import type { ThemePref } from './settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let settings = loadSettings();
const mic = new Microphone();
const tracker = new OnsetTracker({ threshold: settings.threshold });
const keyboard = new Keyboard($('kbd'));

let task: Task = nextTask(settings.mode, settings.level);
let phase: 'asking' | 'feedback' | 'advancing' = 'asking';
let stats = { right: 0, total: 0 };
let advanceTimer = 0;

// ---------- Übung ----------

function showTask() {
  clearTimeout(advanceTimer);
  phase = 'asking';
  renderNote($('staff'), task.clef, task.midi);
  keyboard.clear();
  $('verdict').textContent = '';
  $('verdict').className = 'verdict';
  $('details').innerHTML = '';
  $('hint').textContent = mic.running
    ? 'Sag den Namen laut und spiel die Taste auf dem Klavier.'
    : 'Sag den Namen laut und tipp die Taste unten an – oder starte das Mikrofon.';
  tracker.reset(); // ein noch klingender Ton darf die neue Aufgabe nicht beantworten
}

function newTask() {
  task = nextTask(settings.mode, settings.level, task);
  showTask();
}

function answer(played: number | null, freq?: number) {
  if (phase === 'advancing') return;
  const v: Verdict = judge(task.midi, played);
  phase = 'feedback';
  if (v !== 'unclear') {
    stats.total++;
    if (v === 'correct') stats.right++;
  }
  $('score').textContent = `${stats.right} / ${stats.total}`;
  const el = $('verdict');
  el.textContent = VERDICT_TEXT[v];
  el.className = `verdict ${v}`;

  const rows: [string, string][] = [['Gesucht', germanName(task.midi)]];
  if (played !== null) {
    const extra = freq ? ` (${freq.toFixed(1)} Hz)` : '';
    rows.push(['Erkannt', germanName(played) + extra]);
  }
  const finger = settings.level === 'five' ? fingerFor(task.clef, task.midi) : null;
  if (finger) rows.push(['Finger', finger]);
  $('details').innerHTML = rows.map(([k, val]) => `<dt>${k}</dt><dd>${val}</dd>`).join('');

  keyboard.clear();
  keyboard.mark(task.midi, v === 'correct' ? 'correct' : 'target');
  if (played !== null && played !== task.midi) keyboard.mark(played, 'wrong');
  keyboard.reveal(task.midi);

  if (v === 'correct') {
    phase = 'advancing';
    advanceTimer = window.setTimeout(newTask, 1300);
  } else if (v === 'unclear') {
    $('hint').textContent = 'Nicht gewertet. Nochmal einzeln und ohne Pedal anschlagen.';
  } else {
    $('hint').textContent = 'Versuch es nochmal oder tipp „Nächste Note“.';
  }
}

keyboard.onKey((m) => answer(m));
$('skip').onclick = newTask;

function setMode(m: Mode) {
  settings.mode = m;
  saveSettings(settings);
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
  if (phase === 'asking') showTask();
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
  if (e.type === 'unclear') return answer(null);
  const n = freqToNote(e.freq, settings.a4);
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

// ---------- Start ----------

(async () => {
  applyTheme(settings.theme);
  levelSel.value = settings.level;
  updateFsUi();
  renderSettings();
  updateThresholdMarker();
  await fontsReady();
  setMode(settings.mode);
})();
