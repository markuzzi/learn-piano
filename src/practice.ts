// Übungszeit je Tag, Tagesziel und Tagesserie (nur lokal gespeichert).
import { dayKey } from './stats';

export interface Practice {
  days: Record<string, number>; // Sekunden je Tag (YYYY-MM-DD)
  goalMin: number; // Tagesziel in Minuten
  last: number; // Zeitpunkt der letzten Aktivität (ms), nicht gespeichert
}

export const emptyPractice = (): Practice => ({ days: {}, goalMin: 10, last: 0 });

const MAX_GAP_MS = 45000; // längere Pausen zählen nicht als Üben
const BURST_S = 3; // erster Anschlag nach einer Pause

/** Aktivität (gespielter Ton, Antwort) verbuchen: die Zeit seit der letzten Aktivität zählt, wenn sie kurz war. */
export function touch(p: Practice, now: number, today: string): Practice {
  const gap = now - p.last;
  const add = p.last && gap >= 0 && gap <= MAX_GAP_MS ? gap / 1000 : BURST_S;
  return { ...p, last: now, days: { ...p.days, [today]: (p.days[today] ?? 0) + add } };
}

export const minutesOn = (p: Practice, day: string) => Math.floor((p.days[day] ?? 0) / 60);
export const goalReached = (p: Practice, day: string) => (p.days[day] ?? 0) >= p.goalMin * 60;

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Tage in Folge mit erreichtem Ziel; heute zählt mit, sobald erreicht, unterbricht die Serie aber noch nicht. */
export function dayStreak(p: Practice, today: Date): number {
  let n = 0;
  let d = goalReached(p, dayKey(today)) ? today : addDays(today, -1);
  while (goalReached(p, dayKey(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export interface CalDay {
  key: string;
  day: number; // Tag im Monat
  minutes: number;
  reached: boolean;
  today: boolean;
  future: boolean;
}

/** Kalender: `weeks` Wochen (Montag–Sonntag), die letzte enthält heute. */
export function calendar(p: Practice, today: Date, weeks = 5): CalDay[][] {
  const mondayOffset = (today.getDay() + 6) % 7;
  const start = addDays(today, -mondayOffset - 7 * (weeks - 1));
  const tk = dayKey(today);
  const out: CalDay[][] = [];
  for (let w = 0; w < weeks; w++) {
    const row: CalDay[] = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, w * 7 + i);
      const key = dayKey(d);
      row.push({ key, day: d.getDate(), minutes: minutesOn(p, key), reached: goalReached(p, key), today: key === tk, future: key > tk });
    }
    out.push(row);
  }
  return out;
}

const KEY = 'learn-piano.practice.v1';

export function loadPractice(): Practice {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { days: j.days ?? {}, goalMin: j.goalMin >= 1 && j.goalMin <= 240 ? j.goalMin : 10, last: 0 };
  } catch {
    return emptyPractice();
  }
}

export function savePractice(p: Practice) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ days: p.days, goalMin: p.goalMin }));
  } catch {
    /* ignorieren */
  }
}
