// Fortschritts-Dialog: Tagesziel, Übungskalender, Liedfortschritt und Problemnoten.
import { type Practice, calendar, dayStreak, goalReached, minutesOn } from '../practice';
import { dayKey } from '../stats';

export interface SongRow {
  title: string;
  hands: { label: string; stars: number; pct: number | null }[]; // je geübter Hand
  last: string | null; // YYYY-MM-DD
  count: number; // Durchläufe
}

export interface ProgressData {
  practice: Practice;
  today: Date;
  songs: SongRow[];
  weak: string[];
  onGoal: (minutes: number) => void;
}

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

/** „heute“, „gestern“, „vor 3 Tagen“ oder Datum */
export function agoText(day: string, today: Date): string {
  const [y, m, d] = day.split('-').map(Number);
  const diff = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(y, m - 1, d).getTime()) / 86400000);
  if (diff <= 0) return 'heute';
  if (diff === 1) return 'gestern';
  if (diff < 14) return `vor ${diff} Tagen`;
  return `${d}.${m}.${y}`;
}

export function renderProgress(el: HTMLElement, data: ProgressData) {
  const { practice: p, today } = data;
  const tk = dayKey(today);
  const streak = dayStreak(p, today);
  const cal = calendar(p, today, 5);
  const week = cal[cal.length - 1].reduce((a, d) => a + d.minutes, 0);
  const cells = cal
    .map(
      (row) =>
        `<tr>${row
          .map((d) => {
            const cls = [d.reached ? 'reached' : d.minutes ? 'some' : '', d.today ? 'today' : '', d.future ? 'future' : ''].join(' ');
            return `<td class="${cls}" title="${d.minutes} min"><span class="cd">${d.day}</span><span class="cm">${d.future ? '' : d.minutes ? `${d.minutes}′` : '·'}</span></td>`;
          })
          .join('')}</tr>`,
    )
    .join('');
  const songRows = data.songs.length
    ? data.songs
        .map(
          (s) =>
            `<tr><td>${esc(s.title)}</td><td>${s.hands
              .map((h) => `<span class="ph">${h.label} <span class="stars">${stars(h.stars)}</span>${h.pct !== null ? ` ${h.pct} %` : ''}</span>`)
              .join('')}</td><td>${s.last ? agoText(s.last, today) : '–'}${s.count > 1 ? ` · ${s.count}×` : ''}</td></tr>`,
        )
        .join('')
    : '<tr><td colspan="3" class="small">Noch kein Lied zu Ende gespielt.</td></tr>';
  el.innerHTML = `
    <div class="goal-row">
      <div class="goal-big ${goalReached(p, tk) ? 'reached' : ''}"><b>${minutesOn(p, tk)}</b> / ${p.goalMin} min heute</div>
      <div>${streak ? `🔥 ${streak} ${streak === 1 ? 'Tag' : 'Tage'} in Folge` : 'Noch keine Serie'} · diese Woche ${week} min</div>
      <label class="field">Tagesziel
        <select id="goalSel">${[5, 10, 15, 20, 30, 45, 60].map((m) => `<option value="${m}"${m === p.goalMin ? ' selected' : ''}>${m} min</option>`).join('')}</select>
      </label>
    </div>
    <table class="cal"><thead><tr>${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => `<th>${d}</th>`).join('')}</tr></thead><tbody>${cells}</tbody></table>
    <p class="small">Gezählt wird die Zeit, in der du wirklich spielst (Pausen über 45 Sekunden zählen nicht). Grün = Tagesziel erreicht.</p>
    <h3>Lieder</h3>
    <table class="prog"><thead><tr><th>Lied</th><th>Bestes Ergebnis</th><th>Zuletzt geübt</th></tr></thead><tbody>${songRows}</tbody></table>
    <h3>Problemnoten</h3>
    <p>${data.weak.length ? esc(data.weak.join(' · ')) : '<span class="small">Noch keine auffälligen Noten – weiter so.</span>'}</p>
    ${data.weak.length ? '<p class="small">Die Übungsart „Problemnoten“ fragt genau diese häufiger ab.</p>' : ''}`;
  const sel = el.querySelector<HTMLSelectElement>('#goalSel')!;
  sel.onchange = () => data.onGoal(Number(sel.value));
}
