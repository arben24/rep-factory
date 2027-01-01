import { CONFIG } from '../config';
import { dayKey } from '../game/calendar';
import { passDays } from '../game/care';
import { citySnapshot } from '../game/city';
import { goalsThisWeek, isRestDay } from '../game/game';
import { pointsOn } from '../game/points';
import type { GameState } from '../game/state';
import { openRepairsText } from '../ui/care';

const R = CONFIG.reminders;

export interface Reminder {
  day: string;
  title: string;
  text: string;
  /** So viele Tage müssen seit der letzten Erinnerung vergangen sein. */
  gap: number;
}
/** Liest public/reminder-sw.js. */
export interface ReminderPlan { from: number; to: number; entries: Reminder[] }

/** Das Dringendste zuerst. */
function message(s: GameState, goalsLeft: number): { title: string; text: string } {
  const { power, food, damages } = citySnapshot(s);
  if (power.need > 0 && !power.on) return { title: 'Deine Stadt sitzt im Dunkeln', text: 'Ein paar Übungen, und das Licht geht wieder an.' };
  if (food.need > 0 && !food.on) return { title: 'Deine Bewohner haben Hunger', text: 'Eine Fahrt mit dem Traktor bringt Nachschub.' };
  if (power.need > 0 && power.days <= 1) return { title: 'Der Strom reicht nur noch bis morgen', text: 'Jede Übung lädt die Stadtbatterie, Plank am schnellsten.' };
  if (food.need > 0 && food.days <= 1) return { title: 'Die Nahrung reicht nur noch bis morgen', text: 'Der Traktor steht bereit.' };
  if (damages.length > 0) return { title: 'In deiner Stadt ist etwas kaputt', text: openRepairsText(damages) };
  return goalsLeft === 1
    ? { title: 'Noch ein Tagesziel bis zum Wochenziel', text: 'Dafür bekommst du einen Stern.' }
    : { title: 'Zeit für ein Training?', text: `Noch ${goalsLeft} Tagesziele bis zum Stern dieser Woche.` };
}

/**
 * Rechnet voraus, woran das Spiel an den nächsten Tagen erinnert, wenn bis dahin niemand trainiert.
 * Frei bleiben Ruhetage, Tage mit Training und der Rest der Woche nach dem Wochenziel.
 */
export function reminderPlan(state: GameState, now: number): ReminderPlan {
  const s: GameState = { ...state, care: structuredClone(state.care) };
  const date = new Date(now);
  const entries: Reminder[] = [];
  for (let i = 0; i < R.days; i++) {
    const noon = new Date(date.getFullYear(), date.getMonth(), date.getDate() + i, 12).getTime();
    passDays(s, noon);
    const day = dayKey(noon);
    const goalsLeft = CONFIG.game.weeklyGoal - goalsThisWeek(s, noon);
    if (isRestDay(s, noon) || pointsOn(s, day) > 0 || goalsLeft <= 0) continue;
    // Wer länger wegbleibt, wird seltener erinnert.
    entries.push({ day, gap: i <= 3 ? 1 : i <= 7 ? 2 : 4, ...message(s, goalsLeft) });
  }
  return { from: R.from, to: R.to, entries };
}
