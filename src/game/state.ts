import type { ExerciseId } from '../counter/types';

export type MachineId = 'crank' | 'conveyor' | 'press' | 'hammer' | 'furnace' | 'turbine';
export type UpgradeId = MachineId | 'gears' | 'storage';
export const MACHINE_IDS: readonly MachineId[] = ['crank', 'conveyor', 'press', 'hammer', 'furnace', 'turbine'];
export const UPGRADE_IDS: readonly UpgradeId[] = [...MACHINE_IDS, 'gears', 'storage'];

export type Counts = Record<ExerciseId, number>;
export const noCounts = (): Counts => ({ squat: 0, jumpingJack: 0, kneePushup: 0, pushup: 0, plank: 0 });

export interface GameState {
  version: 2;
  energy: number;
  /** Insgesamt verdiente Energie, für Erfolge. */
  earned: number;
  upgrades: Record<UpgradeId, number>;
  /** Wiederholungen je Kalendertag, beim Plank Sekunden. */
  days: Record<string, Counts>;
  /** Längste Serie am Stück je Übung. */
  records: Counts;
  achievements: string[];
  /** Vollständig geschaffte geführte Trainings. */
  workouts: number;
  /** Liegestütze auf den Knien statt auf den Füßen. */
  kneePushups: boolean;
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
  version: 2,
  energy: 0,
  earned: 0,
  upgrades: { crank: 0, conveyor: 0, press: 0, hammer: 0, furnace: 0, turbine: 0, gears: 0, storage: 0 },
  days: {},
  records: noCounts(),
  achievements: [],
  workouts: 0,
  kneePushups: true,
  lastGoalDay: null,
  restBoostUntil: 0,
  stars: 0,
  lastStarWeek: null,
  updatedAt: now,
});
