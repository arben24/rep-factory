import type { ExerciseId } from '../counter/types';

export type UpgradeId = 'crank' | 'conveyor' | 'press' | 'gears' | 'storage';
export const UPGRADE_IDS: readonly UpgradeId[] = ['crank', 'conveyor', 'press', 'gears', 'storage'];
export const EXERCISE_IDS: readonly ExerciseId[] = ['squat', 'jumpingJack'];

export interface GameState {
  version: 1;
  energy: number;
  upgrades: Record<UpgradeId, number>;
  /** Wiederholungen je Kalendertag. */
  days: Record<string, Record<ExerciseId, number>>;
  /** Letzter Tag, dessen Tagesziel einen Ruhetag ausgelöst hat. */
  lastGoalDay: string | null;
  /** Bis dahin laufen die Maschinen schneller. */
  restBoostUntil: number;
  stars: number;
  /** Montag der Woche, für die es zuletzt einen Stern gab. */
  lastStarWeek: string | null;
  /** Bis zu diesem Zeitpunkt ist die Produktion gutgeschrieben. */
  updatedAt: number;
}

export const newGame = (now: number): GameState => ({
  version: 1,
  energy: 0,
  upgrades: { crank: 0, conveyor: 0, press: 0, gears: 0, storage: 0 },
  days: {},
  lastGoalDay: null,
  restBoostUntil: 0,
  stars: 0,
  lastStarWeek: null,
  updatedAt: now,
});
