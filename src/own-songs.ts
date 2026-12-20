// Eigene Lieder: nur lokal im Browser gespeichert (localStorage), nie im öffentlichen Code.
// Import per Formular oder per Link mit #lied=<base64url(JSON)> – der Teil nach # wird nie an einen Server gesendet.
import type { Level } from './notes';
import { type Song, twoHandSong, parseMelody } from './songs';

export interface OwnSongDef {
  id: string;
  title: string;
  bpm: number;
  beatsPerBar: number;
  level?: Level;
  right: string; // Melodie-Text rechte Hand
  left?: string; // Melodie-Text linke Hand (leer = einhändig)
  meter?: string; // Taktangabe, falls nicht x/4 (z. B. 6/8)
  key?: string; // Tonart fürs Notenblatt (z. B. 'G', 'Dm')
}

const KEY = 'learn-piano.ownsongs.v1';

export function validateDef(d: OwnSongDef): string | null {
  if (!d.title?.trim()) return 'Titel fehlt.';
  if (!(d.bpm >= 20 && d.bpm <= 240)) return 'Tempo zwischen 20 und 240.';
  if (!(d.beatsPerBar >= 2 && d.beatsPerBar <= 12)) return 'Takt (Schläge je Takt) zwischen 2 und 12.';
  try {
    if (!parseMelody(d.right).length) return 'Rechte Hand: keine Töne.';
    if (d.left?.trim()) parseMelody(d.left);
  } catch (e) {
    return (e as Error).message;
  }
  return null;
}

export function defToSong(d: OwnSongDef): Song {
  const s = twoHandSong(`own:${d.id}`, d.title, d.level ?? 'wide', d.bpm, d.beatsPerBar, d.right, d.left ?? '');
  return { ...s, twoHands: !!d.left?.trim(), own: true, meter: d.meter, key: d.key };
}

export function loadOwn(): OwnSongDef[] {
  try {
    const arr = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(arr) ? arr.filter((d) => !validateDef(d)) : [];
  } catch {
    return [];
  }
}

export function saveOwn(list: OwnSongDef[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

/** Hinzufügen oder (gleicher Titel) ersetzen; liefert die gespeicherte Definition. */
export function upsertOwn(d: Omit<OwnSongDef, 'id'> & { id?: string }): OwnSongDef {
  const list = loadOwn();
  const existing = list.find((x) => x.id === d.id || x.title === d.title);
  const def: OwnSongDef = { ...d, id: existing?.id ?? d.id ?? Math.random().toString(36).slice(2, 10) };
  saveOwn([...list.filter((x) => x.id !== def.id), def]);
  return def;
}

export function deleteOwn(id: string) {
  saveOwn(loadOwn().filter((x) => x.id !== id));
}

// ---- Link-Kodierung (UTF-8-sicheres base64url) ----

export function encodeDef(d: Omit<OwnSongDef, 'id'>): string {
  const bytes = new TextEncoder().encode(JSON.stringify(d));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeDef(s: string): Omit<OwnSongDef, 'id'> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

// ---- Datei: alle eigenen Lieder sichern und auf einem anderen Gerät laden (z. B. per Bluetooth übertragen) ----

export function exportOwn(list: OwnSongDef[] = loadOwn()): string {
  const songs = list.map(({ id: _id, ...d }) => d);
  return JSON.stringify({ app: 'learn-piano', version: 1, songs }, null, 1);
}

/**
 * Lieder aus Dateitext übernehmen: JSON (aus „Sichern“, oder Liste) oder Text mit #lied=…-Links.
 * Gleichnamige Lieder werden ersetzt. Liefert Titel der übernommenen Lieder und Fehlermeldungen.
 */
export function importOwn(text: string): { added: OwnSongDef[]; errors: string[] } {
  const added: OwnSongDef[] = [];
  const errors: string[] = [];
  let defs: unknown[] = [];
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const j = JSON.parse(trimmed);
      defs = Array.isArray(j) ? j : Array.isArray(j?.songs) ? j.songs : [j];
    } catch {
      errors.push('Datei ist kein gültiges JSON.');
    }
  } else {
    for (const m of trimmed.matchAll(/lied=([A-Za-z0-9_-]+)/g)) {
      try {
        defs.push(decodeDef(m[1]));
      } catch {
        errors.push('Ein Link ist beschädigt.');
      }
    }
  }
  for (const d of defs as OwnSongDef[]) {
    const err = d && typeof d === 'object' ? validateDef({ ...d, id: 'neu' }) : 'Ungültiger Eintrag.';
    if (err) {
      errors.push(`${(d as OwnSongDef)?.title ?? '?'}: ${err}`);
      continue;
    }
    const { id: _id, ...rest } = d;
    added.push(upsertOwn(rest));
  }
  if (!defs.length && !errors.length) errors.push('Keine Lieder in der Datei gefunden.');
  return { added, errors };
}
