import { CONFIG } from '../config';
import type { GameSnapshot } from '../game/game';
import type { WeekDay, WeekView } from '../game/week';

const { plan, weeklyGoal, deep } = CONFIG.game;
const STATE_TEXT: Record<WeekDay['state'], string> = { done: 'Tagesziel geschafft', part: 'trainiert', planned: 'Training geplant', rest: 'frei' };
const ICONS: Record<WeekDay['state'], string> = {
  done: '<path d="M7 14.5l5 5 9-11"/>', part: '<path d="M9 14h10"/>', planned: '<path d="M5 14h18M8 9v10M20 9v10"/>', rest: '',
};
const nameOf = (day: string, weekday: 'short' | 'long'): string => new Date(`${day}T12:00:00`).toLocaleDateString('de-DE', { weekday });

/** Was heute dran ist und wann es weitergeht. */
export function todayText({ days }: WeekView, restDay: boolean): string {
  const index = days.findIndex((d) => d.today);
  const today = days[index]!;
  const next = days.slice(index + 1).findIndex((d) => d.state === 'planned');
  const then = next < 0 ? '' : ` Nächstes Training: ${next === 0 ? 'morgen' : nameOf(days[index + 1 + next]!.day, 'long')}.`;
  if (days.filter((d) => d.state === 'done').length >= weeklyGoal) return `${today.state === 'done' ? 'Heute geschafft, und damit die ganze Woche!' : 'Die Woche ist geschafft!'} Alles Weitere ist Zugabe.`;
  if (today.state === 'done') return `Heute geschafft!${then}`;
  if (today.state === 'planned') return `Heute ist ein Trainingstag.${then}`;
  return `${restDay ? 'Heute ist Ruhetag.' : 'Heute ist frei.'}${then}`;
}

/** Warum das Tagesziel diese Woche so hoch ist. */
export function goalText({ goal, change }: WeekView): string {
  const head = `Tagesziel diese Woche: ${goal} Punkte`;
  if (change === null) return `${head}. Schaffst du es ${weeklyGoal}-mal, steigt es nächste Woche um ${plan.more}. Nach einer Pause sinkt es wieder.`;
  if (change > 0) return `${head}, ${change} mehr als zuletzt. Du bist stärker geworden!`;
  if (change < 0) return `${head}, ${-change} weniger als zuletzt. So kommst du leicht wieder hinein.`;
  if (goal >= plan.max) return `${head}. Höher steigt es nicht, damit dein Training kurz bleibt.`;
  return `${head}, so viel wie zuletzt. Nach ${weeklyGoal} Tageszielen steigt es um ${plan.more}.`;
}

/** Sieben Tage auf einen Blick, dazu das Ziel und der Weg zu den tiefen Kniebeugen. */
export function renderWeek(root: HTMLElement, deepRoot: HTMLElement, s: GameSnapshot): void {
  const key = JSON.stringify([s.week, s.restDay, s.deep, s.records.squat]);
  if (root.dataset.key === key) return;
  root.dataset.key = key;
  root.innerHTML = `<ol class="days">${s.week.days.map(({ day, state, today }) =>
    `<li class="${state}${today ? ' today' : ''}"${today ? ' aria-current="date"' : ''}><span aria-hidden="true">${nameOf(day, 'short')}</span><svg viewBox="0 0 28 28" aria-hidden="true">${ICONS[state]}</svg><span class="sr">${nameOf(day, 'long')}: ${STATE_TEXT[state]}</span></li>`).join('')}</ol><p class="now"></p><p class="why"></p>`;
  deepRoot.innerHTML = `<strong>Tiefe Kniebeugen</strong><p></p><div class="gate"><span class="bar"><i></i></span><span class="of"></span></div>`;
  root.querySelector('.now')!.textContent = todayText(s.week, s.restDay);
  root.querySelector('.why')!.textContent = goalText(s.week);
  deepRoot.querySelector('p')!.textContent = s.deep.open
    ? `Gehst du hinunter, bis die Oberschenkel waagerecht sind, zählt die Kniebeuge anderthalbfach. ${s.deep.record > 0 ? `Dein Rekord: ${s.deep.record} in Folge.` : 'Nur so tief, wie es ohne Schmerzen geht.'}`
    : `Schaffe ${deep.unlock} Kniebeugen am Stück, dann zählen tiefe anderthalbfach.`;
  deepRoot.querySelector<HTMLElement>('.gate')!.hidden = s.deep.open;
  deepRoot.querySelector('.of')!.textContent = `${Math.min(s.records.squat, deep.unlock)} / ${deep.unlock}`;
  deepRoot.querySelector<HTMLElement>('.bar i')!.style.width = `${Math.min(100, (s.records.squat / deep.unlock) * 100)}%`;
}
