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
  path: {
    paths: { id: string; title: string }[];
    current: string;
    info: string;
    steps: { title: string; done: boolean; text: string }[];
    next: number; // −1 = geschafft
    onPath: (id: string) => void;
    onGo: (index: number) => void;
  };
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
  const pa = data.path;
  const doneCount = pa.steps.filter((x) => x.done).length;
  const nx = pa.steps[pa.next];
  const pathHtml = `
    <h3>Lernpfad</h3>
    <label class="field">Pfad
      <select id="pathSel">${pa.paths.map((x) => `<option value="${x.id}"${x.id === pa.current ? ' selected' : ''}>${esc(x.title)}</option>`).join('')}</select>
    </label>
    <p class="small">${esc(pa.info)} ${doneCount} von ${pa.steps.length} Schritten geschafft.</p>
    <div class="path-next">${
      nx
        ? `<div class="grow"><span class="small">Als Nächstes</span><br><b>${esc(nx.title)}</b> <span class="small">${nx.text}</span></div><button id="pathGo" class="primary">Los</button>`
        : '<div class="grow"><b>Pfad geschafft!</b> Such dir oben den nächsten aus.</div>'
    }</div>
    <ol class="path">${pa.steps
      .map(
        (x, i) =>
          `<li class="${x.done ? 'done' : i === pa.next ? 'next' : ''}">${x.done ? '✓ ' : ''}${esc(x.title)}${
            x.done || i === pa.next ? '' : ` <button data-step="${i}" title="Diesen Schritt jetzt üben">▶\uFE0E</button>`
          }</li>`,
      )
      .join('')}</ol>`;
  el.innerHTML = `
    ${pathHtml}
    <h3>Tagesziel</h3>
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
  const ps = el.querySelector<HTMLSelectElement>('#pathSel')!;
  ps.onchange = () => pa.onPath(ps.value);
  const go = el.querySelector<HTMLButtonElement>('#pathGo');
  if (go) go.onclick = () => pa.onGo(pa.next);
  el.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((b) => (b.onclick = () => pa.onGo(Number(b.dataset.step))));
}
