// MusicXML-Import: Notendatei (z. B. aus MuseScore) lokal in ein eigenes Lied umwandeln.
// Übernommen werden Tonhöhen in ihrer Schreibweise, Dauern, Hände (System 1/2), Taktart, Tonart und Tempo.
// Wie überall in der App: ein Ton je Hand gleichzeitig (Akkorde werden gekürzt), Vorschläge entfallen.
import type { OwnSongDef } from './own-songs';
import { MAJOR_KEYS, MINOR_KEYS } from './midi-import';

// ---------- kleiner XML-Leser (reicht für MusicXML, läuft auch ohne Browser) ----------

export interface XmlNode {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENT[e] ?? m),
  );

export function parseXml(src: string): XmlNode {
  const root: XmlNode = { name: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?[^>]*>|<\/([^\s>]+)\s*>|<([^\s>/]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.text += m[1];
    else if (m[2]) {
      if (stack.length > 1) stack.pop();
    } else if (m[3]) {
      const node: XmlNode = { name: m[3], attrs: {}, children: [], text: '' };
      const ar = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let a: RegExpExecArray | null;
      while ((a = ar.exec(m[4] ?? ''))) node.attrs[a[1]] = unescape(a[2] ?? a[3] ?? '');
      top.children.push(node);
      if (!m[5]) stack.push(node);
    } else if (m[6]) top.text += unescape(m[6]);
  }
  return root;
}

const kid = (n: XmlNode | undefined, name: string) => n?.children.find((c) => c.name === name);
const kids = (n: XmlNode | undefined, name: string) => (n ? n.children.filter((c) => c.name === name) : []);
const txt = (n: XmlNode | undefined, name: string) => kid(n, name)?.text.trim();
const num = (n: XmlNode | undefined, name: string) => {
  const t = txt(n, name);
  return t === undefined || t === '' ? undefined : Number(t);
};
function find(n: XmlNode, name: string): XmlNode | undefined {
  if (n.name === name) return n;
  for (const c of n.children) {
    const r = find(c, name);
    if (r) return r;
  }
  return undefined;
}

// ---------- Umsetzung ----------

interface Ev {
  s: number; // Beginn in Vierteln
  e: number; // Ende in Vierteln
  midi: number;
  name: string; // deutscher Name mit Oktave
  staff: number;
  tieStart: boolean;
  tieStop: boolean;
}

const STEP_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NAT = ['C', '', 'D', '', 'E', 'F', '', 'G', '', 'A', '', 'H'];
const SHARP: Record<number, string> = { 1: 'Cis', 3: 'Dis', 6: 'Fis', 8: 'Gis', 10: 'Ais' };

/** Deutscher Name in der notierten Schreibweise (Fis, Ges, B, Eis …); doppelte Vorzeichen enharmonisch. */
export function germanSpelled(step: string, alter: number, oct: number): string {
  const letter = step === 'B' ? 'H' : step;
  if (alter === 0) return `${letter}${oct}`;
  if (alter === 1) return `${letter}is${oct}`;
  if (alter === -1) return `${step === 'B' ? 'B' : step === 'E' || step === 'A' ? `${letter}s` : `${letter}es`}${oct}`;
  const midi = (oct + 1) * 12 + STEP_PC[step] + alter;
  return `${NAT[midi % 12] || SHARP[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

export interface XmlImport {
  def: Omit<OwnSongDef, 'id'>;
  notes: string[]; // Hinweise zur Umsetzung
}

export function musicXmlToSong(xml: string, fallbackTitle: string): XmlImport {
  const doc = parseXml(xml);
  const score = find(doc, 'score-partwise');
  if (!score) {
    if (find(doc, 'score-timewise')) throw new Error('MusicXML im Format „timewise“ wird nicht unterstützt – bitte als „partwise“ exportieren.');
    throw new Error('Keine MusicXML-Notendatei (score-partwise fehlt).');
  }
  const hints: string[] = [];
  let ts: { num: number; den: number } | null = null;
  let tsChanged = false;
  let key: { fifths: number; minor: boolean } | null = null;
  let tempo: number | null = null;
  let graces = 0;
  let repeats = false;
  let pickup = 0; // Länge eines Auftakts in Vierteln

  const parts = kids(score, 'part').map((part) => {
    const evs: Ev[] = [];
    let div = 1;
    let barStart = 0;
    kids(part, 'measure').forEach((measure, mi) => {
      let cur = barStart;
      let maxPos = barStart;
      let chordStart = barStart;
      for (const el of measure.children) {
        if (el.name === 'attributes') {
          div = num(el, 'divisions') ?? div;
          const time = kid(el, 'time');
          if (time) {
            const t = { num: num(time, 'beats') ?? 4, den: num(time, 'beat-type') ?? 4 };
            if (!ts) ts = t;
            else if (ts.num !== t.num || ts.den !== t.den) tsChanged = true;
          }
          const k = kid(el, 'key');
          if (k && !key) key = { fifths: num(k, 'fifths') ?? 0, minor: txt(k, 'mode') === 'minor' };
        } else if (el.name === 'direction' || el.name === 'sound') {
          const snd = el.name === 'sound' ? el : find(el, 'sound');
          const t = Number(snd?.attrs.tempo ?? find(el, 'per-minute')?.text);
          if (tempo === null && t > 0) tempo = t;
        } else if (el.name === 'barline') {
          if (kid(el, 'repeat') || kid(el, 'ending')) repeats = true;
        } else if (el.name === 'backup') {
          cur -= (num(el, 'duration') ?? 0) / div;
        } else if (el.name === 'forward') {
          cur += (num(el, 'duration') ?? 0) / div;
          maxPos = Math.max(maxPos, cur);
        } else if (el.name === 'note') {
          if (kid(el, 'grace')) {
            graces++;
            continue;
          }
          const dur = (num(el, 'duration') ?? 0) / div;
          const chord = !!kid(el, 'chord');
          const start = chord ? chordStart : cur;
          const pitch = kid(el, 'pitch');
          if (pitch && dur > 0) {
            const step = txt(pitch, 'step') ?? 'C';
            const alter = Math.round(num(pitch, 'alter') ?? 0);
            const oct = num(pitch, 'octave') ?? 4;
            const ties = kids(el, 'tie').map((t) => t.attrs.type);
            evs.push({
              s: start,
              e: start + dur,
              midi: (oct + 1) * 12 + STEP_PC[step] + alter,
              name: germanSpelled(step, alter, oct),
              staff: num(el, 'staff') ?? 1,
              tieStart: ties.includes('start'),
              tieStop: ties.includes('stop'),
            });
          }
          if (!chord) {
            chordStart = cur;
            cur += dur;
            maxPos = Math.max(maxPos, cur);
          }
        }
      }
      const len = maxPos - barStart;
      const full = ts ? ((ts as { num: number; den: number }).num * 4) / (ts as { num: number; den: number }).den : 4;
      if (mi === 0 && len > 0 && len < full - 1e-6) pickup = Math.max(pickup, len);
      barStart = maxPos;
    });
    return evs;
  });

  const time: { num: number; den: number } = ts ?? { num: 4, den: 4 };
  const ks: { fifths: number; minor: boolean } = key ?? { fifths: 0, minor: false };
  if (tsChanged) hints.push('Taktwechsel im Stück – es gilt der erste Takt.');
  if (repeats) hints.push('Wiederholungen und Voltenklammern werden nicht ausgeschrieben.');

  // Hände: ein Part mit zwei Systemen (Klavier) → System 1 rechts, 2 links; sonst die ersten beiden Parts
  const withNotes = parts.filter((p) => p.length);
  if (!withNotes.length) throw new Error('Die MusicXML-Datei enthält keine Noten.');
  const piano = withNotes.find((p) => p.some((e) => e.staff >= 2));
  let right: Ev[];
  let left: Ev[];
  if (piano) {
    right = piano.filter((e) => e.staff < 2);
    left = piano.filter((e) => e.staff >= 2);
    if (withNotes.length > 1) hints.push(`${withNotes.length} Stimmen in der Datei – verwendet wird die Klavierstimme.`);
  } else if (withNotes.length >= 2) {
    const mean = (n: Ev[]) => n.reduce((a, x) => a + x.midi, 0) / n.length;
    [right, left] = mean(withNotes[0]) >= mean(withNotes[1]) ? [withNotes[0], withNotes[1]] : [withNotes[1], withNotes[0]];
    if (withNotes.length > 2) hints.push(`${withNotes.length} Stimmen in der Datei – verwendet werden die ersten beiden.`);
  } else {
    right = withNotes[0];
    left = [];
  }
  if (!right.length) [right, left] = [left, []];

  // Raster: 32stel. Ein App-Schlag ist ein Viertel, bei x/8-Takten ein Achtel.
  const G = 8;
  const unitG = time.den === 8 ? G / 2 : G;
  const barG = (time.num * 4 * G) / time.den;
  const beatsPerBar = barG / unitG;
  if (!Number.isInteger(beatsPerBar) || beatsPerBar < 2 || beatsPerBar > 12) throw new Error(`Taktart ${time.num}/${time.den} wird nicht unterstützt.`);
  const shift = pickup ? barG - Math.round(pickup * G) : 0; // Auftakt: mit Pausen zum vollen Takt auffüllen
  const g = (q: number) => Math.round(q * G) + shift;
  const all = [...right, ...left];
  const off = all.filter((n) => Math.abs(n.s * G - Math.round(n.s * G)) > 0.15).length;
  if (off > all.length * 0.05) hints.push('Viele Töne liegen neben dem 32stel-Raster (z. B. Triolen) – Rhythmus gerundet.');

  let chords = 0;
  const line = (evs: Ev[], top: boolean): string => {
    // Haltebögen: gebundene Töne zu einem langen Ton verbinden
    const sorted = [...evs].sort((a, b) => a.s - b.s);
    const merged: Ev[] = [];
    for (const n of sorted) {
      const prev = n.tieStop ? merged.find((p) => p.tieStart && p.midi === n.midi && Math.abs(p.e - n.s) < 1e-6) : undefined;
      if (prev) {
        prev.e = n.e;
        prev.tieStart = n.tieStart;
      } else merged.push({ ...n });
    }
    const by = new Map<number, Ev[]>();
    for (const n of merged) {
      const s = g(n.s);
      if (g(n.e) <= s) continue;
      if (!by.has(s)) by.set(s, []);
      by.get(s)!.push(n);
    }
    const starts = [...by.keys()].sort((a, b) => a - b);
    const toks: string[] = [];
    let t = 0;
    const emit = (nm: string, len: number) => {
      if (t > 0 && t % barG === 0) toks.push('|');
      const beats = len / unitG;
      toks.push(beats === 1 && nm !== 'P' ? nm : `${nm}:${Number(beats.toFixed(4))}`);
      t += len;
    };
    starts.forEach((s, i) => {
      const c = by.get(s)!;
      if (c.length > 1) chords++;
      const pick = c.reduce((a, b) => ((top ? b.midi > a.midi : b.midi < a.midi) ? b : a));
      const next = starts[i + 1];
      const e = next !== undefined ? Math.min(g(pick.e), next) : g(pick.e);
      if (s > t) emit('P', s - t);
      emit(pick.name, e - s);
    });
    if (t % barG) emit('P', barG - (t % barG));
    return toks.join(' ');
  };
  const r = line(right, true);
  const l = left.length ? line(left, false) : '';
  if (chords) hints.push(`${chords} Akkorde bzw. Mehrstimmigkeit auf einen Ton gekürzt (rechts der höchste, links der tiefste).`);
  if (graces) hints.push(`${graces} Vorschläge weggelassen.`);
  const midis = all.map((n) => n.midi);
  if (Math.min(...midis) < 36 || Math.max(...midis) > 88) hints.push('Tonumfang größer als C2–E6: unter ⚙︎ „Volle Klaviatur“ einschalten.');

  const title = (txt(kid(score, 'work'), 'work-title') || txt(score, 'movement-title') || find(score, 'credit-words')?.text.trim() || fallbackTitle).slice(0, 80);
  const bpm = Math.max(40, Math.min(140, Math.round((((tempo ?? 100) * 0.7 * G) / unitG) / 5) * 5));
  return {
    def: {
      title,
      bpm,
      beatsPerBar,
      meter: `${time.num}/${time.den}`,
      key: (ks.minor ? MINOR_KEYS : MAJOR_KEYS)[ks.fifths + 7] ?? 'C',
      right: r,
      left: l,
    },
    notes: hints,
  };
}
