// Spielstand: Serie (richtig beim ersten Versuch in Folge), persönliche Rekorde, Tageszähler.
// Rekorde gelten je Kombination aus Stufe, Schlüssel und Namenshilfe – leichter üben verfälscht sie nicht.
import type { Level, Mode, Verdict } from './notes';

export interface Stats {
  streak: number; // aktuelle Serie (nur Sitzung, wird nicht gespeichert)
  base: number; // Rekord zu Beginn der aktuellen Serie
  best: Record<string, number>; // Rekordserie je Kombination
  days: Record<string, number>; // richtige Töne je Tag (YYYY-MM-DD)
  total: number; // richtige Töne insgesamt
}

export const emptyStats = (): Stats => ({ streak: 0, base: 0, best: {}, days: {}, total: 0 });

export const recordKey = (level: Level, mode: Mode, names: boolean) => `${level}/${mode}/${names ? 'namen' : 'ohne'}`;

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export interface AttemptResult {
  stats: Stats;
  newRecord: boolean; // alter Rekord in diesem Versuch übertroffen (einmal je Serie gemeldet)
}

/**
 * Einen gewerteten Versuch verbuchen.
 * - richtig beim ersten Versuch: Serie +1, Tages- und Gesamtzähler +1
 * - richtig nach Fehlversuch: Zähler +1, Serie bleibt (sie wurde beim Fehler schon auf 0 gesetzt)
 * - falsche Note/Oktave: Serie = 0
 * - unklar: ändert nichts
 */
export function recordAttempt(s: Stats, key: string, v: Verdict, firstTry: boolean, today: string): AttemptResult {
  if (v === 'unclear') return { stats: s, newRecord: false };
  const next: Stats = { ...s, best: { ...s.best }, days: { ...s.days } };
  if (v !== 'correct') {
    next.streak = 0;
    return { stats: next, newRecord: false };
  }
  next.total++;
  next.days[today] = (next.days[today] ?? 0) + 1;
  if (!firstTry) return { stats: next, newRecord: false };
  if (next.streak === 0) next.base = next.best[key] ?? 0;
  next.streak++;
  if (next.streak > (next.best[key] ?? 0)) next.best[key] = next.streak;
  // Feiern: genau beim Überbieten des alten Rekords; ohne nennenswerten alten Rekord erst bei Serie 5
  const b = next.base;
  const newRecord = next.streak > b && (b >= 3 ? next.streak === b + 1 : next.streak === 5);
  return { stats: next, newRecord };
}

export const bestDay = (s: Stats) => Math.max(0, ...Object.values(s.days));

const KEY = 'learn-piano.stats.v1';

export function loadStats(): Stats {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return { ...emptyStats(), best: p.best ?? {}, days: p.days ?? {}, total: p.total ?? 0 };
    }
  } catch {
    /* ignorieren */
  }
  return emptyStats();
}

export function saveStats(s: Stats) {
  try {
    const { best, days, total } = s;
    localStorage.setItem(KEY, JSON.stringify({ best, days, total }));
  } catch {
    /* ignorieren */
  }
}
