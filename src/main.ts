// Oberfläche: verbindet Übung, Bildschirmklaviatur, Mikrofon/Tracker und Kalibrierung.
import './style.css';
import { Microphone } from './audio/mic';
import { OnsetTracker, type TrackerEvent } from './audio/tracker';
import type { Frame } from './audio/analyze';
import {
  type Level,
  type Mode,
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
import { fontsReady, renderStaff } from './ui/staff';
import { CalibrationWizard } from './ui/calibration-wizard';
import { SongView } from './ui/song-view';
import { synth } from './audio/synth';
import {
  type ExTask,
  type Exercise,
  SPRINT_MS,
  accTask,
  intervalName,
  intervalTask,
  loadNoteStats,
  recordNote,
  saveNoteStats,
  spelledName,
  weakTask,
  weakest,
} from './exercises';
import { dayStreak, goalReached, loadPractice, minutesOn, savePractice, touch } from './practice';
import { renderProgress } from './ui/progress';
import { musicXmlToSong } from './musicxml';
import { isZip, mxlToXml } from './unzip';
import { initInstall } from './ui/install';
import { PATHS, nextStep, stepState, type PathStep } from './path';
import { midiToSong, parseMidi } from './midi-import';
import { noteActivity, setKeepAwake, wakeLockSupported } from './ui/wakelock';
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

let task: ExTask = nextTask(settings.mode, settings.level);
let step = 0; // Intervalle: 0 = erste, 1 = zweite Note
let phase: 'asking' | 'feedback' | 'advancing' | 'over' = 'asking';
let stats = loadStats();
let noteStats = loadNoteStats();
let practice = loadPractice();
let missedThisTask = false; // Fehlversuch bei der aktuellen Aufgabe -> zählt nicht für die Serie
let advanceTimer = 0;
let prevSolved: number | null = null; // zuletzt richtig gespielte Taste (klingt evtl. noch nach)
let taskShownAt = 0;
const NEXT_DELAY_MS = 350; // Pause nach „Richtig“ bis zur nächsten Note
const NEXT_DELAY_REVEAL_MS = 650;
let muteUntil = 0; // solange hört das Mikrofon den eigenen Ton der App – nicht werten
let earHeard = false; // Gehörtraining: der Ton wurde schon einmal vorgespielt (Audio ist freigeschaltet)
const sprint = { state: 'idle' as 'idle' | 'run' | 'over', end: 0, count: 0, timer: 0 };

const ex = (): Exercise => settings.exercise;
const target = () => (step === 1 && task.next !== undefined ? task.next : task.midi);

// ---------- Übungszeit / Tagesziel ----------

function touchPractice() {
  const today = dayKey(new Date());
  const before = goalReached(practice, today);
  practice = touch(practice, Date.now(), today);
  savePractice(practice);
  renderGoal(!before && goalReached(practice, today));
}

function renderGoal(celebrate = false) {
  const now = new Date();
  const today = dayKey(now);
  const streak = dayStreak(practice, now);
  const b = $('goalBtn');
  b.textContent = `${streak ? `🔥${streak} · ` : ''}${minutesOn(practice, today)}/${practice.goalMin} min`;
  b.classList.toggle('reached', goalReached(practice, today));
  if (celebrate) {
    b.classList.remove('record');
    void b.offsetWidth;
    b.classList.add('record');
  }
}

// ---------- Übung ----------

function makeTask(prev?: ExTask): ExTask {
  switch (ex()) {
    case 'weak':
      return weakTask(settings.mode, settings.level, noteStats, prev);
    case 'acc':
      return accTask(settings.mode, settings.level, prev);
    case 'interval':
      return intervalTask(settings.mode, settings.level, prev);
    default:
      return nextTask(settings.mode, settings.level, prev);
  }
}

/** Notensystem zur aktuellen Aufgabe zeichnen. reveal: Namen zeigen, auch wenn die Namenshilfe aus ist. */
function drawTask(reveal = false) {
  const names = settings.showNames || reveal;
  const label = (m: number, alt?: number) => (names ? spelledName(m, alt) : undefined);
  if (ex() === 'ear' && !reveal) return renderStaff($('staff'), task.clef, [], '?');
  if (task.next !== undefined) {
    return renderStaff($('staff'), task.clef, [
      { midi: task.midi, label: label(task.midi), done: step > 0 || reveal },
      { midi: task.next, label: label(task.next), done: reveal },
    ]);
  }
  renderStaff($('staff'), task.clef, [{ midi: task.midi, alt: task.alt, label: label(task.midi, task.alt) }]);
}

function showTask() {
  clearTimeout(advanceTimer);
  phase = sprint.state === 'over' && ex() === 'sprint' ? 'over' : 'asking';
  missedThisTask = false;
  step = 0;
  drawTask();
  keyboard.clear();
  $('verdict').textContent = '';
  $('verdict').className = 'verdict';
  $('details').innerHTML = '';
  $('hint').textContent = ex() === 'ear' && !earHeard ? 'Tippe „Ton hören“ und such den Ton auf dem Klavier.' : '';
  tracker.reset(); // ein noch klingender Ton darf die neue Aufgabe nicht beantworten
  if (ex() === 'ear' && earHeard && !songView.active) playEar();
}

function newTask() {
  taskShownAt = performance.now();
  task = makeTask(task);
  showTask();
}

/** Gehörtraining: den gesuchten Ton vorspielen; das Mikrofon hört so lange weg. */
function playEar() {
  synth.ensure();
  earHeard = true;
  synth.note(task.midi, synth.now + 0.05, 0.9, 1);
  muteUntil = performance.now() + 1500;
  taskShownAt = performance.now() + 1000;
  setTimeout(() => tracker.reset(), 1450);
  if ($('hint').textContent?.startsWith('Tippe')) $('hint').textContent = '';
}

function answer(played: number | null, freq?: number) {
  if (phase === 'advancing' || phase === 'over') return;
  const want = target();
  const v: Verdict = judge(want, played);
  phase = 'feedback';
  if (v !== 'unclear') {
    touchPractice();
    if (ex() === 'sprint' && sprint.state === 'idle') startSprint();
  }
  const r = recordAttempt(stats, currentKey(), v, !missedThisTask, dayKey(new Date()));
  stats = r.stats;
  saveStats(stats);
  const el = $('verdict');
  el.textContent = VERDICT_TEXT[v];
  el.className = `verdict ${v}${r.newRecord ? ' record' : ''}`;

  const ear = ex() === 'ear';
  const rows: [string, string][] = [['Gesucht', ear && v !== 'correct' ? '?' : spelledName(want, step === 0 ? task.alt : 0)]];
  if (played !== null) {
    const extra = freq ? ` (${freq.toFixed(1)} Hz)` : '';
    rows.push(['Erkannt', germanName(played) + extra]);
  }
  const finger = settings.level === 'five' && ex() !== 'acc' ? fingerFor(task.clef, want) : null;
  if (finger && !ear) rows.push(['Finger', finger]);
  if (task.next !== undefined && (settings.showNames || (v === 'correct' && step === 1))) {
    rows.push(['Intervall', intervalName(task.midi, task.next)]);
  }
  $('details').innerHTML = rows.map(([k, val]) => `<dt>${k}</dt><dd>${val}</dd>`).join('');

  if (settings.feedbackSound && !ear && (v === 'correct' || v === 'wrong-note' || v === 'wrong-octave')) {
    synth.feedback(v === 'correct' ? 'ok' : 'bad');
    muteUntil = performance.now() + 500;
  }
  keyboard.clear();
  if (!ear || v === 'correct') {
    keyboard.mark(want, v === 'correct' ? 'correct' : 'target');
    keyboard.reveal(want);
  }
  if (played !== null && played !== want) keyboard.mark(played, 'wrong');

  if (v === 'correct') {
    $('hint').textContent = '';
    prevSolved = want;
    if (task.next !== undefined && step === 0) {
      // Intervall: erste Note sitzt, jetzt die zweite
      step = 1;
      phase = 'asking';
      taskShownAt = performance.now();
      drawTask();
      renderStats(r.newRecord);
      return;
    }
    // Einzelnoten fließen in die Problemnoten-Statistik ein
    if (task.next === undefined && !ear && task.alt === undefined) {
      noteStats = recordNote(noteStats, task.clef, task.midi, !missedThisTask, performance.now() - taskShownAt);
      saveNoteStats(noteStats);
    }
    // Name nach dem Treffer einblenden (falls die Namenshilfe aus ist)
    if (!settings.showNames || ear || task.next !== undefined) drawTask(true);
    phase = 'advancing';
    let delay = settings.showNames ? NEXT_DELAY_MS : NEXT_DELAY_REVEAL_MS;
    if (ear) delay = 1100;
    if (ex() === 'sprint') {
      sprint.count++;
      delay = 120;
      renderSprint();
    }
    advanceTimer = window.setTimeout(newTask, delay);
  } else if (v === 'unclear') {
    $('hint').textContent = 'Nicht gewertet. Nochmal einzeln und ohne Pedal anschlagen.';
  } else {
    missedThisTask = true;
    $('hint').textContent = ear
      ? `Zu ${played! < want ? 'tief' : 'hoch'} – such weiter ${played! < want ? 'oben' : 'unten'}.`
      : 'Versuch es nochmal oder tipp „Nächste Note“.';
  }
  renderStats(r.newRecord);
}

// ---------- Tempo-Challenge ----------

const sprintKey = () => `sprint/${settings.level}/${settings.mode}/${settings.showNames ? 'namen' : 'ohne'}`;

function renderSprint() {
  const left = sprint.state === 'run' ? Math.max(0, sprint.end - performance.now()) : sprint.state === 'idle' ? SPRINT_MS : 0;
  $('sprintTime').textContent = String(Math.ceil(left / 1000));
  $('sprintCount').textContent = String(sprint.count);
  $('sprintBest').textContent = String(stats.best[sprintKey()] ?? 0);
  $('sprintStart').textContent = sprint.state === 'idle' ? 'Los' : 'Nochmal';
}

function startSprint() {
  sprint.state = 'run';
  sprint.count = 0;
  sprint.end = performance.now() + SPRINT_MS;
  clearInterval(sprint.timer);
  sprint.timer = window.setInterval(() => {
    if (performance.now() >= sprint.end) endSprint();
    else renderSprint();
  }, 200);
  renderSprint();
}

function endSprint() {
  clearInterval(sprint.timer);
  clearTimeout(advanceTimer);
  sprint.state = 'over';
  phase = 'over';
  const old = stats.best[sprintKey()] ?? 0;
  const record = sprint.count > old;
  if (record) {
    stats = { ...stats, best: { ...stats.best, [sprintKey()]: sprint.count } };
    saveStats(stats);
  }
  renderSprint();
  const el = $('verdict');
  el.textContent = `Zeit um: ${sprint.count} Noten`;
  el.className = `verdict correct${record && old > 0 ? ' record' : ''}`;
  $('hint').textContent = record && old > 0 ? `Neuer Rekord! Vorher ${old}.` : old ? `Rekord: ${Math.max(old, sprint.count)}. „Nochmal“ startet neu.` : '„Nochmal“ startet neu.';
  keyboard.clear();
}

function resetSprint() {
  clearInterval(sprint.timer);
  sprint.state = 'idle';
  sprint.count = 0;
  renderSprint();
}

keyboard.onKey((m) => (songView.active ? songView.onPlayed(m) : answer(m)));

// ---------- Spielstand ----------

const currentKey = () => recordKey(settings.level, settings.mode, settings.showNames) + (ex() === 'read' ? '' : `/${ex()}`);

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

const fingerBox = $<HTMLInputElement>('setFingers');
fingerBox.checked = settings.showFingers;
fingerBox.onchange = () => {
  settings.showFingers = fingerBox.checked;
  saveSettings(settings);
  songView.setFingers(settings.showFingers);
};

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
  resetSprint();
  showTask();
};
$('skip').onclick = newTask;

function setMode(m: Mode) {
  settings.mode = m;
  saveSettings(settings);
  resetStreak();
  resetSprint();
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
  resetSprint();
  newTask();
};

const exSel = $<HTMLSelectElement>('exercise');
function applyExercise() {
  exSel.value = ex();
  $('sprintBox').hidden = ex() !== 'sprint';
  $('earPlay').hidden = ex() !== 'ear';
  document.body.dataset.exercise = ex();
}
exSel.onchange = () => {
  settings.exercise = exSel.value as Exercise;
  saveSettings(settings);
  applyExercise();
  resetStreak();
  resetSprint();
  newTask();
};
$('earPlay').onclick = playEar;
$('sprintStart').onclick = () => {
  resetSprint();
  newTask();
  startSprint();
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
  micBtn.textContent = mic.running ? 'Mikro aus' : 'Mikro an';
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
  if (f.rms >= tracker.opts.threshold) noteActivity(); // ein Ton am Mikrofon hält den Bildschirm an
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
    if (e.type === 'note') songView.onPlayed(freqToNote(e.freq, settings.a4).midi, e.onsetT - settings.micLatencyMs, true);
    return;
  }
  if (performance.now() < muteUntil) return; // eigener Ton der App
  // Nachklang der vorigen, richtig gespielten Taste: nicht werten, auf den nächsten Anschlag warten
  if (e.type === 'unclear') {
    if (prevSolved !== null && performance.now() - taskShownAt < 1500) return;
    return answer(null);
  }
  const n = freqToNote(e.freq, settings.a4);
  if (phase !== 'advancing' && ex() !== 'ear' && n.midi === prevSolved && n.midi !== target()) {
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
declare const __APP_VERSION__: string;
$('appVersion').textContent = __APP_VERSION__;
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
  const fallback = file.name.replace(/\.(musicxml|mxl|xml)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Lied';
  let text = '';
  try {
    text = isZip(buf) ? await mxlToXml(buf) : new TextDecoder().decode(buf);
  } catch (e) {
    $('ownIoMsg').textContent = (e as Error).message;
    return;
  }
  if (/<score-(partwise|timewise)[\s>]/.test(text.slice(0, 5000)) || isZip(buf)) {
    try {
      const { def, notes } = musicXmlToSong(text, fallback);
      const err = validateDef({ ...def, id: 'neu' });
      if (err) throw new Error(err);
      const saved = upsertOwn(def);
      $('ownIoMsg').textContent = `Geladen: ${saved.title}. ${notes.join(' ')}`;
      setView('songs');
      songView.selectId(`own:${saved.id}`);
    } catch (e) {
      $('ownIoMsg').textContent = `MusicXML-Datei konnte nicht gelesen werden: ${(e as Error).message}`;
    }
    return;
  }
  const { added, errors } = importOwn(text);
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
  noteStats = {};
  saveNoteStats(noteStats);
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
songView.onActivity = touchPractice;
songView.setFingers(settings.showFingers);

// ---------- Fortschritt: Tagesziel, Kalender, Lieder, Problemnoten ----------

const progDlg = $<HTMLDialogElement>('progressDlg');
function showProgress() {
  const path = PATHS.find((p) => p.id === settings.path) ?? PATHS[0];
  const ctx = { best: stats.best, songBest: songView.bestMap };
  renderProgress($('progressBody'), {
    practice,
    today: new Date(),
    songs: songView.progressRows(),
    weak: weakest(noteStats, 6).map((w) => `${germanName(w.midi)} (${w.clef === 'treble' ? 'Violin' : 'Bass'})`),
    onGoal: (min) => {
      practice = { ...practice, goalMin: min };
      savePractice(practice);
      renderGoal();
      showProgress();
    },
    path: {
      paths: PATHS.map((p) => ({ id: p.id, title: p.title })),
      current: path.id,
      info: path.info,
      steps: path.steps.map((st) => ({ title: st.title, ...stepState(st, ctx) })),
      next: nextStep(path, ctx),
      onPath: (id) => {
        settings.path = id;
        saveSettings(settings);
        showProgress();
      },
      onGo: (i) => {
        progDlg.close();
        goStep(path.steps[i]);
      },
    },
  });
}
/** Einen Schritt des Lernpfads öffnen: Übung bzw. Lied samt Hand einstellen. */
function goStep(st: PathStep) {
  if (st.kind === 'song') {
    setView('songs');
    songView.open(st.song, st.hand);
    return;
  }
  settings.exercise = st.kind === 'sprint' ? 'sprint' : st.exercise;
  settings.level = st.level;
  settings.showNames = st.names;
  saveSettings(settings);
  levelSel.value = st.level;
  namesBox.checked = st.names;
  applyExercise();
  setView('read');
  setMode(st.mode); // setzt Serie und Tempo-Challenge zurück und zeigt eine neue Aufgabe
  $('hint').textContent = `Lernpfad: ${st.title} – Ziel ${st.kind === 'sprint' ? `${st.count} Noten in 60 Sekunden` : `Serie ${st.streak}`}.`;
}

$('goalBtn').onclick = () => {
  showProgress();
  progDlg.showModal();
};
$('progressClose').onclick = () => progDlg.close();
initInstall($<HTMLButtonElement>('installBtn'), $('installNote'));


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
  renderGoal();
  applyExercise();
  renderSprint();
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
