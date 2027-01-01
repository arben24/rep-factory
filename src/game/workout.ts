import type { ExerciseId } from '../counter/types';
import type { Counts } from './state';

interface PlanStep {
  exercise: 'squat' | 'jumpingJack' | 'pushup' | 'plank';
  /** Anteil des eigenen Rekords am Stück, begrenzt auf min bis max. */
  share: number;
  min: number;
  max: number;
  restMs: number;
}
export interface WorkoutPlan { id: string; name: string; text: string; rounds: number; steps: PlanStep[] }

const step = (exercise: PlanStep['exercise'], share: number, min: number, max: number, restS: number): PlanStep =>
  ({ exercise, share, min, max, restMs: restS * 1000 });

/** Die Umfänge wachsen mit den eigenen Rekorden und sind nach oben begrenzt. */
export const WORKOUTS: readonly WorkoutPlan[] = [
  { id: 'start', name: 'Frühschicht', text: 'Kurz und locker zum Einstieg', rounds: 2,
    steps: [step('jumpingJack', 0.5, 10, 30, 20), step('squat', 0.6, 6, 20, 40)] },
  { id: 'strength', name: 'Kraftschicht', text: 'Beine, Arme und Rumpf', rounds: 3,
    steps: [step('squat', 0.6, 6, 25, 40), step('pushup', 0.6, 2, 15, 40), step('plank', 0.6, 10, 60, 60)] },
  { id: 'pushups', name: 'Liegestütz-Aufbau', text: 'Viele kurze Sätze auf dem Weg zu 10 am Stück', rounds: 5,
    steps: [step('pushup', 0.5, 2, 12, 60)] },
  { id: 'circuit', name: 'Volllast', text: 'Ganzer Körper, wenig Pause', rounds: 3,
    steps: [step('jumpingJack', 0.5, 15, 50, 15), step('squat', 0.6, 8, 25, 20), step('pushup', 0.5, 2, 15, 20), step('plank', 0.5, 10, 60, 60)] },
];

export interface WorkoutStep { exercise: ExerciseId; amount: number; restMs: number; round: number }

export function planSteps(plan: WorkoutPlan, records: Counts, kneePushups: boolean): WorkoutStep[] {
  return Array.from({ length: plan.rounds }, (_, i) =>
    plan.steps.map((s) => {
      const exercise: ExerciseId = s.exercise === 'pushup' && kneePushups ? 'kneePushup' : s.exercise;
      const amount = Math.min(s.max, Math.max(s.min, Math.round(records[exercise] * s.share)));
      return { exercise, amount, restMs: s.restMs, round: i + 1 };
    }),
  ).flat();
}

/** Führt durch ein Training: Übung, Pause, nächste Übung. Kennt keine Uhr, die Zeit kommt von außen. */
export class WorkoutRun {
  index = 0;
  done = 0;
  restUntil: number | null = null;

  constructor(readonly plan: WorkoutPlan, readonly steps: WorkoutStep[]) {}

  get step(): WorkoutStep | null {
    return this.steps[this.index] ?? null;
  }
  get finished(): boolean {
    return this.index >= this.steps.length;
  }

  /** Zählt eine Wiederholung. Wer schon in der Pause weitermacht, beendet sie damit. */
  add(exercise: ExerciseId, amount: number, t: number): 'progress' | 'step-done' | 'finished' | null {
    const step = this.step;
    if (!step || step.exercise !== exercise) return null;
    this.restUntil = null;
    this.done += amount;
    if (this.done < step.amount) return 'progress';
    this.done = 0;
    this.index += 1;
    if (this.finished) return 'finished';
    this.restUntil = t + step.restMs;
    return 'step-done';
  }

  /** Gibt einmal true zurück, wenn die Pause vorbei ist. */
  tick(t: number): boolean {
    if (this.restUntil === null || t < this.restUntil) return false;
    this.restUntil = null;
    return true;
  }

  skip(t: number): void {
    if (this.restUntil !== null) this.restUntil = t;
  }
}
