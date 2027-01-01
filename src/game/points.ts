import { CONFIG } from '../config';
import { EXERCISE_IDS } from '../counter/types';
import { mondayOf } from './calendar';
import type { Counts, GameState } from './state';

const G = CONFIG.game;
type Trained = Pick<GameState, 'days' | 'deep' | 'goals'>;

/** Zuschlag in Punkten für eine tiefe Kniebeuge. */
export const DEEP_EXTRA = G.exercises.squat.points * (G.deep.factor - 1);

export const pointsOf = (counts: Counts, deep: number): number =>
  EXERCISE_IDS.reduce((sum, id) => sum + counts[id] * G.exercises[id].points, deep * DEEP_EXTRA);

/** Trainingspunkte eines Tages. Sie hängen nur von echten Wiederholungen ab, nicht von Maschinen oder Boni. */
export function pointsOn(s: Trained, day: string): number {
  const counts = s.days[day];
  return counts ? pointsOf(counts, s.deep[day] ?? 0) : 0;
}

/** Tagesziel, das an diesem Tag galt. Der Wochenplan legt es je Woche fest, davor galt der Anfangswert. */
export const goalOn = (s: Trained, day: string): number => s.goals[mondayOf(day)] ?? G.dailyGoal;
export const goalReachedOn = (s: Trained, day: string): boolean => pointsOn(s, day) >= goalOn(s, day);
