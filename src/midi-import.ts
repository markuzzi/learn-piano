// MIDI-Datei → eigenes Lied (ein Ton je Hand). Läuft komplett im Browser; die Datei verlässt das Gerät nicht.
// Gleiche Regeln wie tools/convert.py: Raster 32stel, Akkorde → rechts der höchste, links der tiefste Ton,
// überlappende Töne enden beim nächsten Einsatz, sehr kurze Vorschläge entfallen.
import type { OwnSongDef } from './own-songs';

interface RawNote {
  start: number; // Ticks
  dur: number;
  key: number;
}

export interface MidiData {
  division: number; // Ticks je Viertel
  tracks: { name: string; notes: RawNote[] }[];
  timeSigs: { tick: number; num: number; den: number }[];
  keySigs: { tick: number; sf: number; minor: boolean }[];
  tempos: { tick: number; bpm: number }[];
}

export function parseMidi(buf: ArrayBuffer): MidiData {
  const d = new Uint8Array(buf);
  const str = (o: number) => String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]);
  const u32 = (o: number) => ((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]) >>> 0;
  if (d.length < 14 || str(0) !== 'MThd') throw new Error('Keine MIDI-Datei.');
  const ntr = (d[10] << 8) | d[11];
  const division = (d[12] << 8) | d[13];
  if (division & 0x8000) throw new Error('MIDI mit SMPTE-Zeitbasis wird nicht unterstützt.');
  const out: MidiData = { division, tracks: [], timeSigs: [], keySigs: [], tempos: [] };
  let pos = 8 + u32(4);
  for (let t = 0; t < ntr && pos + 8 <= d.length; t++) {
    const len = u32(pos + 4);
    if (str(pos) !== 'MTrk') {
      pos += 8 + len;
      continue;
    }
    let i = pos + 8;
    const end = Math.min(d.length, i + len);
    pos = end;
    let tick = 0;
    let status = 0;
    let name = '';
    const on = new Map<number, number[]>(); // Kanal*128+Taste → Startticks
    const notes: RawNote[] = [];
    const vlq = () => {
      let v = 0;
      for (;;) {
        const b = d[i++];
        v = (v << 7) | (b & 0x7f);
        if (!(b & 0x80) || i >= end) return v;
      }
    };
    while (i < end) {
      tick += vlq();
      const b = d[i];
      if (b === 0xff) {
        const type = d[i + 1];
        i += 2;
        const l = vlq();
        if (type === 0x58) out.timeSigs.push({ tick, num: d[i], den: 2 ** d[i + 1] });
        else if (type === 0x59) out.keySigs.push({ tick, sf: (d[i] << 24) >> 24, minor: d[i + 1] === 1 });
        else if (type === 0x51) out.tempos.push({ tick, bpm: Math.round(60000000 / ((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])) });
        else if (type === 0x03) name = new TextDecoder('latin1').decode(d.subarray(i, i + l));
        i += l;
        continue;
      }
      if (b === 0xf0 || b === 0xf7) {
        i++;
        i += vlq();
        continue;
      }
      if (b & 0x80) {
        status = b;
        i++;
      }
      const hi = status & 0xf0;
      const ch = status & 0x0f;
      if (hi === 0x80 || hi === 0x90) {
        const key = d[i];
        const vel = d[i + 1];
        i += 2;
        if (ch === 9) continue; // Schlagzeug
        const id = ch * 128 + key;
        if (hi === 0x90 && vel > 0) {
          if (!on.has(id)) on.set(id, []);
          on.get(id)!.push(tick);
        } else {
          const s = on.get(id)?.shift();
          if (s !== undefined) notes.push({ start: s, dur: tick - s, key });
        }
      } else if (hi === 0xc0 || hi === 0xd0) i += 1;
      else i += 2;
    }
    if (notes.length) out.tracks.push({ name, notes: notes.sort((a, b) => a.start - b.start || a.key - b.key) });
  }
  if (!out.tracks.length) throw new Error('Die MIDI-Datei enthält keine Noten.');
  return out;
}

const NAT: Record<number, string> = { 0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'H' };
const SHARP: Record<number, string> = { 1: 'Cis', 3: 'Dis', 6: 'Fis', 8: 'Gis', 10: 'Ais' };
const FLAT: Record<number, string> = { 1: 'Des', 3: 'Es', 6: 'Ges', 8: 'As', 10: 'B' };
const FLAT_ORDER = [10, 3, 8, 1, 6]; // B Es As Des Ges
export const MAJOR_KEYS = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
export const MINOR_KEYS = ['Abm', 'Ebm', 'Bbm', 'Fm', 'Cm', 'Gm', 'Dm', 'Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'D#m', 'A#m'];

/** Schreibweise der schwarzen Tasten nach Tonart: in ♭-Tonarten die ♭ der Tonart (und das nächste), sonst ♯; B statt Ais bei wenigen ♯. */
function spelling(sf: number): Record<number, string> {
  const flats = new Set<number>(sf < 0 ? FLAT_ORDER.slice(0, Math.min(5, -sf + 1)) : sf <= 1 ? [10] : []);
  const out: Record<number, string> = {};
  for (const pc of [1, 3, 6, 8, 10]) out[pc] = flats.has(pc) ? FLAT[pc] : SHARP[pc];
  return out;
}

export interface MidiImport {
  def: Omit<OwnSongDef, 'id'>;
  notes: string[]; // Hinweise zur Umsetzung
}

export function midiToSong(data: MidiData, title: string): MidiImport {
  const hints: string[] = [];
  const div = data.division;
  const ts = data.timeSigs[0] ?? { num: 4, den: 4 };
  if (data.timeSigs.some((t) => t.num !== ts.num || t.den !== ts.den)) hints.push('Taktwechsel im Stück – es gilt der erste Takt.');
  const ks = data.keySigs[0] ?? { sf: 0, minor: false };
  const sp = spelling(ks.sf);
  const name = (k: number) => (NAT[k % 12] ?? sp[k % 12]) + String(Math.floor(k / 12) - 1);

  // Hände: zwei Spuren → die höhere ist rechts; eine Spur → Teilung bei C4; mehr → die beiden größten
  let tracks = data.tracks;
  if (tracks.length > 2) {
    hints.push(`${tracks.length} Spuren – verwendet werden die beiden mit den meisten Tönen.`);
    tracks = [...tracks].sort((a, b) => b.notes.length - a.notes.length).slice(0, 2);
  }
  const mean = (n: RawNote[]) => n.reduce((a, x) => a + x.key, 0) / n.length;
  let right: RawNote[];
  let left: RawNote[];
  if (tracks.length === 1) {
    right = tracks[0].notes.filter((n) => n.key >= 60);
    left = tracks[0].notes.filter((n) => n.key < 60);
    if (left.length && right.length) hints.push('Nur eine Spur – Hände bei C4 geteilt.');
  } else {
    [right, left] = mean(tracks[0].notes) >= mean(tracks[1].notes) ? [tracks[0].notes, tracks[1].notes] : [tracks[1].notes, tracks[0].notes];
  }
  if (!right.length) [right, left] = [left, []];

  // Raster: 32stel. Ein App-Schlag ist ein Viertel, bei x/8-Takten ein Achtel.
  const G = 8; // Rasterpunkte je Viertel
  const g = (tick: number) => Math.round((tick * G) / div);
  const unitG = ts.den === 8 ? G / 2 : G;
  const barG = (ts.num * 4 * G) / ts.den;
  const beatsPerBar = barG / unitG;
  const all = [...right, ...left];
  const off = all.filter((n) => Math.abs((n.start * G) / div - g(n.start)) > 0.15).length;
  if (off > all.length * 0.05) hints.push('Viele Töne liegen neben dem 32stel-Raster (Triolen oder frei gespielt) – Rhythmus gerundet.');

  let chords = 0;
  let graces = 0;
  const line = (notes: RawNote[], top: boolean): string => {
    const by = new Map<number, { e: number; key: number; stretch: boolean }[]>();
    for (const n of notes) {
      const s = g(n.start);
      const rawEnd = ((n.start + n.dur) * G) / div;
      // Vorschlag: kürzer als ein 32stel und neben dem Raster
      if (g(n.start + n.dur) <= s || ((n.dur * G) / div < 1 && (n.start * G) % div !== 0)) {
        graces++;
        continue;
      }
      // Ende neben dem Raster (durch einen Vorschlag verkürzt): aufrunden, später bis zum nächsten Einsatz verlängern
      const inexact = ((n.start + n.dur) * G) % div !== 0;
      const e = inexact ? Math.ceil(rawEnd) : rawEnd;
      if (e <= s) continue;
      if (!by.has(s)) by.set(s, []);
      by.get(s)!.push({ e, key: n.key, stretch: inexact });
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
      const pick = c.reduce((a, b) => ((top ? b.key > a.key : b.key < a.key) ? b : a));
      const next = starts[i + 1];
      let e = pick.e;
      if (next !== undefined && (e > next || (pick.stretch && next - e <= 2))) e = next;
      if (s > t) emit('P', s - t);
      emit(name(pick.key), e - s);
    });
    if (t % barG) emit('P', barG - (t % barG));
    return toks.join(' ');
  };
  const r = line(right, true);
  const l = left.length ? line(left, false) : '';
  if (chords) hints.push(`${chords} Akkorde auf einen Ton gekürzt (rechts der höchste, links der tiefste).`);
  if (graces) hints.push(`${graces} sehr kurze Töne (Vorschläge) weggelassen.`);
  const keys = all.map((n) => n.key);
  const lo = Math.min(...keys);
  const hi = Math.max(...keys);
  if (lo < 36 || hi > 88) hints.push('Tonumfang größer als C2–E6: unter ⚙︎ „Volle Klaviatur“ einschalten.');
  if (!Number.isInteger(beatsPerBar) || beatsPerBar < 2 || beatsPerBar > 12) throw new Error(`Taktart ${ts.num}/${ts.den} wird nicht unterstützt.`);

  const tempo = data.tempos[0]?.bpm ?? 100;
  const bpm = Math.max(40, Math.min(140, Math.round((tempo * 0.7 * G) / unitG / 5) * 5));
  return {
    def: {
      title,
      bpm,
      beatsPerBar,
      meter: `${ts.num}/${ts.den}`,
      key: (ks.minor ? MINOR_KEYS : MAJOR_KEYS)[ks.sf + 7] ?? 'C',
      right: r,
      left: l,
    },
    notes: hints,
  };
}
