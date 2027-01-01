import { CONFIG } from '../config';
import type { ExerciseId } from '../counter/types';
import { collectAchievements } from './achievements';
import type { Achievement } from './achievements';
import { dayKey } from './calendar';
import { foodNeed, foodDays } from './city';
import { PROJECT_IDS, machineOf } from './state';
import type { GameState, MachineId, ProjectId, RideId } from './state';

const R = CONFIG.game.rides;

/** Jede Fahrt gehört zu einem Fahrzeug und einer Übung. */
export const RIDES: Record<RideId, { project: ProjectId; exercise: MachineId }> = {
  tractor: { project: 'tractor', exercise: 'squat' },
  train: { project: 'locomotive', exercise: 'jumpingJack' },
  ship: { project: 'ship', exercise: 'plank' },
  rocket: { project: 'rocket', exercise: 'pushup' },
};

/** Nummer des Bauprojekts, das die Fahrt freischaltet. */
export const rideProject = (id: RideId): number => PROJECT_IDS.indexOf(RIDES[id].project);
export const rideOpen = (s: Pick<GameState, 'projectsDone'>, id: RideId): boolean => s.projectsDone > rideProject(id);

/** Länge der Fahrt in Wiederholungen ohne Schwung, nach dem eigenen Rekord. */
export function rideGoal(s: GameState, id: RideId): number {
  const { exercise } = RIDES[id];
  const record = s.records[exercise === 'pushup' && s.kneePushups ? 'kneePushup' : exercise];
  const [min, max] = R.goal[exercise];
  return Math.round(Math.min(max, Math.max(min, record * R.share)));
}

/** Für so viele Tage bringt die ganze Fahrt Nahrung. null, wenn sie keine bringt oder niemand welche braucht. */
export function rideFoodDays(s: GameState, id: RideId): number | null {
  const need = foodNeed(s);
  const { exercise } = RIDES[id];
  const points = CONFIG.game.exercises[exercise === 'pushup' && s.kneePushups ? 'kneePushup' : exercise].points;
  const food = rideGoal(s, id) * points * CONFIG.game.food.charge[id];
  return need === 0 || food === 0 ? null : Math.max(1, Math.round(Math.min(foodDays(s), food / need)));
}

/** Eine laufende Fahrt. Nur die passende Übung bewegt das Fahrzeug. */
export class RideRun {
  private way = 0;
  constructor(readonly id: RideId, readonly exercise: ExerciseId, readonly goal: number) {}

  /** Zurückgelegter Anteil, 0 bis 1. */
  get progress(): number {
    return Math.min(1, this.way / this.goal);
  }
  get finished(): boolean {
    return this.progress >= 1;
  }
  /** Erreichte Haltepunkte. */
  get stops(): number {
    return Math.floor(this.progress * R.stops + 1e-9);
  }
  /** So viele Wiederholungen fehlen noch, wenn kein Schwung mithilft. */
  get left(): number {
    return Math.max(0, Math.ceil(this.goal - this.way - 1e-9));
  }

  /** Gleichmäßiger Rhythmus bringt das Fahrzeug weiter. Liefert den eben erreichten Haltepunkt. */
  add(exercise: ExerciseId, amount: number, tempo: number): number | null {
    if (this.finished || machineOf(exercise) !== RIDES[this.id].exercise) return null;
    const before = this.stops;
    this.way += amount * (1 + tempo * R.tempoBoost);
    return this.stops > before ? this.stops - 1 : null;
  }
}

/** Belohnung für eine ganze Fahrt. Bausteine gibt es nur für die erste am Tag, damit niemand überzieht. */
export function finishRide(s: GameState, id: RideId, now: number): { bricks: number; achievements: Achievement[] } {
  const today = dayKey(now);
  const bricks = s.rides.lastDay === today ? 0 : R.bricks;
  s.rides.lastDay = today;
  s.rides.done[id] += 1;
  s.questBricks += bricks;
  return { bricks, achievements: collectAchievements(s) };
}
